# Getting started

You need **Node.js 22+** and **pnpm 12** (`npm i -g pnpm`). Choose where Supabase runs:

- **Option A: hosted Supabase (recommended, no Docker).** A free project for development.
- **Option B: local Supabase stack.** Runs the whole of Supabase in Docker (`pnpm db:start`).

Everything else runs locally: the API runs in `wrangler dev` (Cloudflare's workerd runtime) and the frontend in Vite.

## 1. Install

```bash
pnpm install
cp .env.example .env
```

## 2a. Hosted Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. **Project Settings → API Keys**: copy the **publishable** key into `VITE_SUPABASE_PUBLISHABLE_KEY` and the **secret** key into `SUPABASE_SECRET_KEY`. Copy the project URL into both `VITE_SUPABASE_URL` and `SUPABASE_URL`.
3. **Connect** (top bar) → copy the **Session pooler** connection string (works over IPv4) into `DATABASE_URL`, with your database password filled in. Do not use the transaction pooler (port 6543) here.
4. **Authentication → URL Configuration**: set _Site URL_ to `http://localhost:5173` and add `http://localhost:5173/**` to _Redirect URLs_. Email confirmation links and password-reset links are only redirected to allow-listed URLs.
5. **Authentication → Sign In / Providers → Email**: keep _Confirm email_ on. In development the built-in email service is rate-limited (a few emails per hour); configure SMTP in _Authentication → Emails_ for real use.
6. Apply the schema:

   ```bash
   pnpm db:migrate          # shows pending migrations and asks for confirmation
   ```

`SUPABASE_JWT_SECRET` stays empty: new projects sign tokens with asymmetric keys, which the API verifies against the project's public JWKS. Set it only if your project still uses the legacy HS256 secret.

## 2b. Local Supabase (Docker)

```bash
pnpm db:start            # first run downloads the Supabase images
```

It prints the local URLs and keys. Use:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key printed by db:start>
SUPABASE_SECRET_KEY=<secret key printed by db:start>
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

`supabase/config.jsonc` already allow-lists `http://localhost:5173` for redirects and requires email confirmation. Emails are captured by the local mail viewer at http://127.0.0.1:54324. Then run `pnpm db:migrate`.

## 3. Run

```bash
pnpm db:seed     # optional: admin@example.com and member@example.com (password printed)
pnpm dev
```

- App: http://localhost:5173
- API docs (Swagger UI): http://localhost:5173/api/docs
- OpenAPI document: http://localhost:5173/api/v1/openapi.json

`pnpm dev` first checks `.env` (missing values, or a secret key accidentally placed in a `VITE_` variable).

## 4. Become an admin

Roles are stored in the database and cannot be changed from the browser. Promote your account:

```bash
pnpm db:promote you@example.com
```

Sign out and back in (or reload), and the **Users** section appears in the sidebar.

## Troubleshooting

| Symptom                                           | Fix                                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| "Configuration required" page                     | `VITE_*` values missing in `.env`; restart `pnpm dev` after editing.                                       |
| API returns 503 `SERVICE_UNAVAILABLE`             | Server configuration is invalid; the Worker log names the variable.                                        |
| `/api/v1/health/ready` reports `degraded`         | `DATABASE_URL` is wrong or the database is unreachable.                                                    |
| Every API call returns 401                        | `SUPABASE_URL` differs from `VITE_SUPABASE_URL`, or (legacy projects only) `SUPABASE_JWT_SECRET` is wrong. |
| Confirmation link opens but you are not signed in | Expected when the link is opened in a different browser (PKCE). The email is confirmed; sign in normally.  |
| Sign-up email never arrives                       | Hosted: built-in email limits; configure SMTP. Local: check http://127.0.0.1:54324.                        |
