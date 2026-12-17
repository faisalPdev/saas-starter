# Configuration

## Where values come from

| Context              | Public (browser) values                                                    | Server values                                                                            | Secrets                              |
| -------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------ |
| Local (`pnpm dev`)   | root `.env` (`VITE_*`, read by Vite)                                       | root `.env` (loaded by `wrangler dev --env-file`), overriding `vars` in `wrangler.jsonc` | root `.env`                          |
| Staging / production | GitHub Environment **variables**, injected at `pnpm build`                 | `env.<name>.vars` in `apps/api/wrangler.jsonc`                                           | `wrangler secret put … --env <name>` |
| Tests                | fixed test values in `tests/support/harness.ts` and `playwright.config.ts` | same                                                                                     | same (fake)                          |

Only variables prefixed `VITE_` are compiled into the browser bundle. Everything else is server-only. Never commit `.env`; `.env.example` documents every variable.

## Reference

### Public (`VITE_*`)

| Variable                        | Required | Description                                                                                  |
| ------------------------------- | -------- | -------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | yes      | Supabase project URL                                                                         |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | yes      | Publishable (or legacy anon) key. The app refuses to start with a secret or service-role key |
| `VITE_API_URL`                  | no       | API origin for split mode; empty = same origin                                               |
| `VITE_APP_NAME`                 | no       | Display name (default "SaaS Starter")                                                        |

### Server

| Variable               | Required         | Secret | Description                                                                  |
| ---------------------- | ---------------- | ------ | ---------------------------------------------------------------------------- |
| `ENVIRONMENT`          | yes              |        | `development`, `test`, `staging`, `production`. Production hides `/api/docs` |
| `APP_URL`              | yes              |        | Public URL of the app (links, redirects)                                     |
| `SUPABASE_URL`         | yes              |        | Must match `VITE_SUPABASE_URL`; JWT issuer and JWKS source                   |
| `SUPABASE_SECRET_KEY`  | yes              | ✔      | Admin API (create/delete users) and Supabase Storage                         |
| `SUPABASE_JWT_SECRET`  | no               | ✔      | Only for legacy HS256 projects                                               |
| `DATABASE_URL`         | if no Hyperdrive | ✔      | Postgres connection (local dev, scripts)                                     |
| `HYPERDRIVE` (binding) | deployed         |        | Pooled database connection                                                   |
| `WEBHOOK_SECRET`       | for webhooks     | ✔      | HMAC secret; webhooks return 503 without it                                  |
| `ALLOWED_ORIGINS`      | no               |        | Comma-separated CORS origins (split mode)                                    |
| `LOG_LEVEL`            | no               |        | `debug`, `info`, `warn`, `error` (default `info`)                            |
| `R2_PUBLIC_URL`        | with R2          |        | Public base URL of the R2 bucket for avatar links                            |

Optional bindings: `CACHE` (KV), `STORAGE_BUCKET` (R2), `JOBS_QUEUE` (Queues), `RATE_LIMITER` (Rate Limiting). See [cloudflare](cloudflare.md).

### Tooling

| Variable                                        | Used by                   |
| ----------------------------------------------- | ------------------------- |
| `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN` | `pnpm db:types`           |
| `SEED_PASSWORD`                                 | `pnpm db:seed` (optional) |

## Validation

- **API:** `core/config/env.ts` validates all server values with Zod on the first request of each isolate. If anything is invalid, every request returns `503 SERVICE_UNAVAILABLE` and the log lists each problem. The service fails closed instead of running half-configured.
- **Web:** `lib/env.ts` validates `VITE_*` at startup and shows a setup screen naming the missing values.
- **`pnpm dev`:** `scripts/check-env.mjs` checks `.env` before starting anything.

## Adding a variable

1. Add it to `.env.example` with a comment.
2. Server: add it to `Bindings` (`core/types/env.ts`) and the Zod schema (`core/config/env.ts`). Public non-secret values: add to `vars` in each `wrangler.jsonc` environment. Secrets: `wrangler secret put NAME --env staging` (and production).
3. Browser: name it `VITE_…`, add it to `lib/env.ts`, and to the build step `env:` in `.github/workflows/deploy.yml` plus GitHub Environment variables.
