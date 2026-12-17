# Authentication and security

## Flows

All credential handling happens between the browser and **Supabase Auth** using the **publishable key**. The API never sees passwords.

| Flow               | Browser                                                                                     | Supabase Auth                                  | Result                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- |
| Sign-up            | `/register` → `signUp({ email, password, data: { full_name } })`                            | Creates `auth.users`, sends confirmation email | Trigger `on_auth_user_created` inserts `public.profiles` with role `user` |
| Email verification | Link → `/auth/callback?code=…`                                                              | PKCE code exchange                             | Session stored; redirect to dashboard                                     |
| Sign-in            | `/login` → `signInWithPassword`                                                             | Returns access + refresh token                 | Session in `localStorage`, auto-refreshed                                 |
| Password reset     | `/forgot-password` → `resetPasswordForEmail` (same message whether or not the email exists) | Sends recovery link                            | `/reset-password` (recovery session) → `updateUser({ password })`         |
| Sign-out           | `signOut()`                                                                                 | Revokes refresh token                          | Query cache cleared so the next user sees nothing stale                   |
| Profile            | `/profile` → API `PATCH /profile`, `POST /profile/avatar`; password via `updateUser`        |                                                |                                                                           |

Every API request carries `Authorization: Bearer <access token>` (added by `lib/api-client.ts`, refreshing the token first if needed).

## Token verification (API)

`core/security/jwt.ts`, used by the `authenticate` middleware:

1. Read the token's header `alg`.
2. **Asymmetric (ES256/RS256/EdDSA, default for new projects):** verify against `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`. Keys are cached per isolate and refetched when an unknown `kid` appears (key rotation).
3. **HS256 (legacy projects):** verified only if `SUPABASE_JWT_SECRET` is set; otherwise rejected.
4. Always enforced: signature, `exp`, `iss = ${SUPABASE_URL}/auth/v1`, `aud = authenticated`, `role = authenticated`, `sub` present. `alg: none` and anon/service tokens are rejected.
5. Load `role` and `email` from `public.profiles` by `sub`. A valid token for a deleted user gets 401.

Access tokens are short-lived (1 hour by default). A signed-out session's access token remains valid until it expires; for stricter needs, shorten the JWT expiry in Supabase or check `session_id` against `auth.sessions` in `authenticate`.

## Authorization model

- **Roles** live in `public.profiles.role` (`user` | `admin`). They are **never** read from `user_metadata`/`raw_user_meta_data`, which users can edit themselves. A test proves that signing up with `{ "role": "admin" }` in metadata yields a normal user.
- **Who can change roles:** only admins through `PATCH /api/v1/users/:id`, or an operator with `pnpm db:promote`. In the database, `authenticated` has column-level `UPDATE` only on `full_name` and `avatar_url`, so even a direct Data API call cannot change `role`, `email` or `id`.
- **Admin endpoints** (`/api/v1/users/*`) use `authenticate` + `requireRole("admin")` and run on the privileged connection. Safeguards: admins cannot demote or delete themselves, and the last admin cannot be demoted.
- **User endpoints** (`/profile`, `/projects`) run inside `withRls`, as the `authenticated` role with the caller's claims, so RLS applies. Queries also filter by owner explicitly.
- **Frontend guards** (`RequireAuth`, `RequireRole`, hidden nav items) are UX only. The API enforces everything.

## Row Level Security

| Table            | `authenticated` can                                                | `anon`  | Notes                                                                                                            |
| ---------------- | ------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `profiles`       | `SELECT` own row; `UPDATE (full_name, avatar_url)` own row         | nothing | Inserted by trigger; deleted by cascade from `auth.users`                                                        |
| `projects`       | `SELECT/INSERT/UPDATE (name, description, status)/DELETE` own rows | nothing | `owner_id` defaults to `auth.uid()`; `WITH CHECK` prevents inserting for others; ownership cannot be transferred |
| `webhook_events` | nothing                                                            | nothing | RLS on, no policies, no grants: backend only                                                                     |

Supabase grants `ALL` on new `public` tables to `anon` and `authenticated` by default. The migration revokes those grants and re-grants the minimum. **Do the same for every new table** (see [adding a feature](adding-a-feature.md)).

These rules are tested directly in SQL (`tests/integration/rls.test.ts`), independent of the API.

### RLS from a Worker

The Worker connects to Postgres as a privileged role through Hyperdrive, so Supabase's automatic "JWT → role" mapping (which happens in PostgREST) does **not** apply. `withRls` (in `infrastructure/database/client.ts`) recreates it inside a transaction:

```sql
select set_config('request.jwt.claims', '<verified claims json>', true),
       set_config('request.jwt.claim.sub', '<user id>', true);
set local role authenticated;
-- … feature queries; auth.uid() now returns the caller, policies apply …
```

Both settings are transaction-local, so they cannot leak to another request reusing the pooled connection. Only claims from a verified JWT are ever passed in.

## Secrets

| Secret                              | Where it lives                        | Never                               |
| ----------------------------------- | ------------------------------------- | ----------------------------------- |
| `SUPABASE_SECRET_KEY`               | Cloudflare secret / local `.env`      | in `VITE_*`, in the browser, in git |
| `DATABASE_URL` / Hyperdrive origin  | Cloudflare secret / Hyperdrive config | in the browser                      |
| `SUPABASE_JWT_SECRET` (legacy only) | Cloudflare secret                     | in the browser                      |
| `WEBHOOK_SECRET`                    | Cloudflare secret                     | in the browser                      |

Safeguards: the frontend refuses to start if `VITE_SUPABASE_PUBLISHABLE_KEY` looks like a secret or service-role key; `pnpm dev` refuses any `VITE_` variable holding one; an E2E check confirms the dev bundle contains no secret.

## Other protections

- **Input validation:** Zod on every body, query and path parameter; unknown fields are stripped (users cannot set `ownerId` or `role` through extra fields).
- **Uploads:** size limit enforced before parsing; image type sniffed from magic bytes (the declared type is ignored); random object keys under the user's prefix.
- **Webhooks:** HMAC-SHA256 over `timestamp.body`, 5-minute replay window, constant-time comparison, idempotency by `(provider, event_id)`.
- **Headers:** strict CSP for API responses and the SPA (`_headers`), `X-Frame-Options: DENY`, HSTS, `nosniff`, referrer policy.
- **Rate limiting:** per client IP for all `/api/*`, with a stricter limit for webhooks.
- **Errors:** 500 responses never include internal messages or stack traces; the request id links them to logs.
- **Search:** `LIKE` wildcards in user input are escaped; all SQL is parameterized by Drizzle.

## Checklist for production

- [ ] Email confirmation on; custom SMTP configured; redirect URLs list only your domains.
- [ ] Leaked-password protection and a password policy enabled in Supabase Auth.
- [ ] `RATE_LIMITER` binding enabled (in-memory limiting is per isolate).
- [ ] Update the CSP `connect-src` in `apps/web/public/_headers` to your Supabase project URL.
- [ ] `ALLOWED_ORIGINS` empty unless you use split mode.
- [ ] At least one admin promoted; no shared admin accounts.
- [ ] Data API (PostgREST) exposure reviewed in Supabase: if the browser never queries tables directly, you can disable the Data API for `public`; RLS protects it either way.
