-- Custom migration (drizzle-kit generate --custom): logic Drizzle cannot express.

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
--> statement-breakpoint
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
--> statement-breakpoint
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Profile lifecycle, driven by auth.users.
-- The role is ALWAYS the column default ('user'): it is never read from
-- raw_user_meta_data, which users can edit themselves.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), '')
  );
  return new;
end;
$$;
--> statement-breakpoint
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
--> statement-breakpoint
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;
--> statement-breakpoint
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();
--> statement-breakpoint
revoke execute on function public.handle_new_user() from public, anon, authenticated;
--> statement-breakpoint
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Privileges. Supabase grants ALL on new public tables to anon/authenticated by
-- default; tighten to least privilege. RLS policies then restrict rows.
-- ---------------------------------------------------------------------------
revoke all on table public.profiles, public.projects, public.webhook_events from anon, authenticated;
--> statement-breakpoint
grant select on table public.profiles to authenticated;
--> statement-breakpoint
-- Column-level grant: users can never change their own role, id or email.
grant update (full_name, avatar_url) on table public.profiles to authenticated;
--> statement-breakpoint
grant select, insert, delete on table public.projects to authenticated;
--> statement-breakpoint
-- Ownership cannot be transferred: owner_id is not updatable.
grant update (name, description, status) on table public.projects to authenticated;
--> statement-breakpoint
-- webhook_events: no grants. Only the backend's privileged connection can access it.

-- ---------------------------------------------------------------------------
-- Avatars bucket for Supabase Storage (skipped where the storage schema is absent).
-- Uploads go through the API with the secret key; the bucket is public-read.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
    on conflict (id) do nothing;
  end if;
end
$$;
