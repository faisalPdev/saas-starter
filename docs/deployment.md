# Deployment

## Environments

|                     | Local                             | Staging                        | Production              |
| ------------------- | --------------------------------- | ------------------------------ | ----------------------- |
| Worker              | `wrangler dev`                    | `saas-starter-staging`         | `saas-starter`          |
| Supabase            | hosted dev project or local stack | separate project               | separate project        |
| Database connection | `DATABASE_URL`                    | Hyperdrive (staging)           | Hyperdrive (production) |
| Deployed by         | —                                 | push to `main`                 | manual workflow run     |
| Migrations          | `pnpm db:migrate`                 | "Database migrations" workflow | same, with approval     |

Use **separate Supabase projects** per environment, so staging data, users and keys never mix with production.

## One-time setup (per environment)

1. **Supabase project**
   - Auth → URL configuration: Site URL = the environment's `APP_URL`; Redirect URLs = `https://<app-domain>/**`.
   - Auth → Emails: configure SMTP; keep email confirmation on.
   - Apply migrations (below) and promote the first admin (`DATABASE_URL=… pnpm db:promote you@company.com`).
2. **Cloudflare**

   ```bash
   cd apps/api
   pnpm exec wrangler login
   pnpm exec wrangler hyperdrive create saas-starter-staging --connection-string="<session pooler or direct URL>"
   # put the id into env.staging.hyperdrive in wrangler.jsonc, and fill env.staging.vars
   pnpm exec wrangler secret put SUPABASE_SECRET_KEY --env staging
   pnpm exec wrangler secret put WEBHOOK_SECRET --env staging      # if you use webhooks
   pnpm exec wrangler secret put SUPABASE_JWT_SECRET --env staging # legacy HS256 projects only
   ```

   Secrets can be set before the first deploy; Wrangler creates the Worker if needed.
3. **Frontend headers:** in `apps/web/public/_headers`, replace `https://*.supabase.co` in `connect-src` with your project URLs if you want a tighter CSP.
4. **GitHub** (Settings → Environments → `staging`, `production`):
   - Secrets: `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers"), `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL` (for migrations).
   - Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `APP_URL`, optionally `VITE_API_URL`.
   - Protect `production` with required reviewers.

## Release process

**Migrations first, then code**, and every migration must work with the code that is already running ([expand/contract](database.md#safe-zero-downtime-changes)).

1. Merge to `main`. CI runs lint, typecheck, unit + integration tests, migration verification, build, a Wrangler dry run, and E2E tests.
2. If the change includes migrations: Actions → **Database migrations** → `staging`, `dry_run: true` to review, then again with `dry_run: false`.
3. Push to `main` deploys staging automatically (**Deploy** workflow), followed by a readiness smoke test (`/api/v1/health/ready`).
4. Verify staging.
5. Production: run **Database migrations** for `production` (if needed), then **Deploy** with `production`.

Manual alternative from a machine with the right `.env`:

```bash
pnpm db:migrate                         # against DATABASE_URL in .env
VITE_SUPABASE_URL=… VITE_SUPABASE_PUBLISHABLE_KEY=… pnpm deploy:staging
```

`pnpm deploy:*` builds the frontend with whatever `VITE_*` values are in the environment (and the root `.env`). Check that they are the target environment's values.

## Rollback

**Code:** every deploy is a Worker version. Roll back in seconds:

```bash
cd apps/api
pnpm exec wrangler deployments list --env production
pnpm exec wrangler rollback --env production            # previous version
pnpm exec wrangler rollback <version-id> --env production
```

Rollback restores the Worker code **and** its static assets together. It does not change secrets, bindings or the database.

**Database:** migrations are forward-only. To undo, write a new migration that reverses the change. Because migrations are backward compatible (expand/contract), rolling the code back does not require rolling the schema back. For data loss, use Supabase backups / point-in-time recovery (paid plans).

## Gradual rollouts (optional)

Wrangler can upload a version without serving it and shift traffic gradually:

```bash
pnpm exec wrangler versions upload --env production
pnpm exec wrangler versions deploy <new-version>@10% <old-version>@90% --env production
```

Both versions run at once, which is another reason to keep migrations backward compatible.

## Custom domains

Add a route in each environment of `wrangler.jsonc`:

```jsonc
"routes": [{ "pattern": "app.example.com", "custom_domain": true }]
```

Then update `APP_URL`, the Supabase Site URL and redirect URLs.

## Split deployment mode

The default serves frontend and API from one Worker. To split them (for example, frontend on Cloudflare Pages or another host, API on `api.example.com`):

1. Deploy the Worker as API only: remove the `assets` block (or leave it; it is harmless).
2. Set `ALLOWED_ORIGINS=https://app.example.com` in the Worker's `vars`. CORS is enabled only when this is set.
3. Build the frontend with `VITE_API_URL=https://api.example.com` and host `apps/web/dist` anywhere. Keep `_headers` (or equivalent) and add the API origin to `connect-src`.
4. Auth needs no change: tokens are sent in the `Authorization` header, not cookies.

## Pre-launch checklist

- [ ] Separate Supabase projects; production database password stored only in Hyperdrive and the GitHub `production` environment.
- [ ] Hyperdrive ids and `vars` filled in for each environment; secrets set with `wrangler secret put`.
- [ ] Auth redirect URLs and Site URL point to the production domain; SMTP configured.
- [ ] `RATE_LIMITER` binding enabled; optional services declared per environment.
- [ ] First admin promoted; `/api/docs` returns 404 in production (by design).
- [ ] Error reporting hooked up (`setErrorReporter`) and Workers Logs checked.
- [ ] Backups / PITR plan chosen in Supabase.
- [ ] Security checklist in [auth and security](auth-and-security.md#checklist-for-production).
