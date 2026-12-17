# Database

Supabase Postgres, accessed with **Drizzle ORM** and **postgres.js**. The Drizzle schema is the source of truth; migrations are generated SQL, reviewed, committed, and applied with the **Supabase CLI**.

## Schema

`apps/api/src/infrastructure/database/schema/`

| Table            | Purpose                                              | Key constraints                                                                                                      |
| ---------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `profiles`       | One row per auth user: email, name, avatar, **role** | PK = FK → `auth.users(id)` on delete cascade; unique email; RLS                                                      |
| `projects`       | Example user-owned resource                          | FK → `profiles` cascade; name length 1–120 (CHECK); indexes `(owner_id, created_at desc)`, `(owner_id, status)`; RLS |
| `webhook_events` | Inbound webhook log for idempotency and retries      | unique `(provider, event_id)`; index `(status, received_at)`; RLS, backend only                                      |

Enums: `app_role`, `project_status`, `webhook_event_status`. Relations (`relations.ts`) enable `db.query.*` with `with: {…}`.

Triggers (custom migration): `set_updated_at` on update; `on_auth_user_created` creates profiles; `on_auth_user_email_updated` keeps the email in sync.

## Migration workflow

```bash
# 1. Edit the Drizzle schema (apps/api/src/infrastructure/database/schema/*.ts)
# 2. Generate SQL into supabase/migrations (Supabase timestamp naming)
pnpm db:generate
# 3. Review the SQL. For things Drizzle cannot express (triggers, functions, grants):
pnpm --filter @saas/api db:generate:custom --name my_change
# 4. Check: schema and migrations in sync, all migrations apply on a fresh database
pnpm db:verify
# 5. Apply to your development database (Supabase CLI)
pnpm db:migrate
# 6. Optional: Supabase-generated types for supabase-js users
pnpm db:types
```

- `supabase/migrations/meta/` holds Drizzle's snapshots, which it needs to diff the next change. The Supabase CLI ignores the folder. Commit it.
- Applied migrations are recorded in `supabase_migrations.schema_migrations`. **Never edit a migration that has been applied anywhere**; add a new one.
- Do not use `drizzle-kit push` or `drizzle-kit migrate`: they would create a second migration history.
- Types: Drizzle infers row types from the schema (`typeof projects.$inferSelect`), used throughout the API. `pnpm db:types` additionally writes Supabase's generated types to `packages/shared/src/database.types.ts` (needs `SUPABASE_PROJECT_REF` and `SUPABASE_ACCESS_TOKEN`).

### Safe, zero-downtime changes

Migrations run separately from deploys (see [deployment](deployment.md)), so old code must keep working against the new schema:

1. **Expand:** add nullable columns or new tables, backfill. Deploy migration.
2. Deploy code that uses the new shape.
3. **Contract:** drop old columns in a later migration, once no deployed code reads them.

Renames are add + backfill + switch + drop. Create large indexes with `create index concurrently` in a custom migration, without other statements in that file.

## Connecting from Workers

| Context             | Connection                                                       |
| ------------------- | ---------------------------------------------------------------- |
| Deployed Worker     | `HYPERDRIVE` binding (pooled, low-latency, optional query cache) |
| `wrangler dev`      | `DATABASE_URL` from `.env`                                       |
| Scripts, migrations | `DATABASE_URL` (direct or session pooler: port 5432)             |
| Tests               | PGlite (in-process Postgres) with the same migrations            |

`createDatabase()` creates a small per-request postgres.js client (`max: 5`, `fetch_types: false`). Hyperdrive maintains the real pool. The client is closed after the response with `waitUntil`.

## Querying

- **User-scoped data:** always through `withRls(db, auth.claims, (tx) => …)`. Everything inside is one transaction as role `authenticated`.
- **Admin/system operations:** use `db` directly (privileged; bypasses RLS). Only from routes guarded by `requireRole("admin")` or from jobs.
- **Transactions:** `db.transaction(async (tx) => …)`; see `users.service.ts` (update + "at least one admin" check, atomically).
- **Joins and aggregations:** `users.repository.ts` joins `profiles` with `auth.users` and counts projects with `GROUP BY`; `projects.repository.ts` groups by status.
- **Pagination:** `toLimitOffset` + a `count()` query with the same filters. For very large tables, switch hot lists to keyset pagination (`where (created_at, id) < (…)`).

## Seeding

`pnpm db:seed` creates `admin@example.com` and `member@example.com` through the Supabase Admin API (so `auth.users` and identities are valid), sets roles, and inserts sample projects. It is idempotent. Password: `SEED_PASSWORD` or the default printed at the end. Do not run it against production.
