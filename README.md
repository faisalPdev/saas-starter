# SaaS Starter

A reusable full-stack SaaS foundation: **React + Hono on a single Cloudflare Worker, Supabase Auth and Postgres, Drizzle ORM**, with type-safe API contracts end to end, Row Level Security, and tests that run without Docker or cloud accounts.

Clone it, rename it, delete the example `projects` feature when you no longer need it, and build your product as new feature modules.

```
Browser ──► Cloudflare Worker ─┬─► Static assets (React SPA, served without running the Worker)
                               └─► /api/* ─► Hono ─► Drizzle ─► Hyperdrive ─► Supabase Postgres (RLS)
Supabase Auth issues JWTs ──────────────────► verified by the API (JWKS)
```

## Free to start: no VPS, no servers, no platform bill

You can build, launch and run a real product on this stack **for $0** while you find your first users. There is no VPS to rent, no server to patch, no Docker host, no Kubernetes and no paid platform subscription:

| Piece                | Runs on                                 | Cost to start                                                |
| -------------------- | --------------------------------------- | ------------------------------------------------------------ |
| Frontend (React SPA) | Cloudflare Workers Static Assets        | Free; static requests are unlimited and don't run the Worker |
| API (Hono)           | Cloudflare Workers (serverless, global) | Free plan with a daily request allowance                     |
| Database pooling     | Cloudflare Hyperdrive                   | Included in the free plan (daily query limit)                |
| Postgres + Auth      | Supabase                                | Free project                                                 |
| CI/CD                | GitHub Actions                          | Free minutes for public and private repos                    |
| Local development    | Your machine (Node.js only, no Docker)  | Free                                                         |

Everything scales without re-architecting: when you outgrow the free tiers you switch on paid plans (Workers Paid, Supabase Pro) and keep the same code, the same deploy and the same database.

Know the free-tier trade-offs before you rely on them: free Supabase projects **pause after a period of inactivity** and have limited database size and built-in email sending, and Cloudflare's free plan has daily request and CPU limits. That's fine for building, demos and early users. Move production to paid plans once you have paying customers. Limits change, so check the current pricing pages. See [Costs and limits](docs/costs.md).

## What you get

| Area          | Included                                                                                                                                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend      | React 19, Vite 8, Tailwind CSS 4, shadcn/ui, React Router 8, TanStack Query, React Hook Form + Zod, light/dark theme, responsive sidebar layout, reusable data table, pagination, search and filters in the URL, dialogs, toasts, loading/error/empty states |
| Backend       | Hono 5 with `/api/v1` REST routes, Zod validation, OpenAPI 3.1 + Swagger UI, standard response and error envelopes, request IDs, structured JSON logs, security headers, rate limiting, CORS for split deployments, signed webhooks, health checks           |
| Type safety   | Hono RPC: the frontend client is typed from the API's route definitions. Shared Zod schemas in `@saas/shared` validate forms in the browser and requests on the server.                                                                                      |
| Auth          | Supabase Auth: sign-up, email verification, sign-in, sign-out, password reset, session refresh, profile management. The API verifies JWTs (JWKS or legacy secret) and reads roles from the database.                                                         |
| Authorization | Database-backed roles (`user`, `admin`), admin-only user management, Postgres RLS on every table, column-level grants so users cannot change their own role                                                                                                  |
| Database      | Drizzle schema → Drizzle Kit SQL migrations → stored in `supabase/migrations` → applied with the Supabase CLI. Triggers, constraints, indexes, relations, transactions, joins, aggregations.                                                                 |
| Cloudflare    | Workers + Static Assets, Hyperdrive. Optional and off by default: R2, KV, Queues, Cron Triggers, Rate Limiting (and a recipe for Durable Objects).                                                                                                           |
| Quality       | Biome, strict TypeScript, Vitest unit + integration tests (real migrations on in-process Postgres), Playwright E2E against the real Worker runtime, GitHub Actions CI/CD                                                                                     |

## Quick start

Requirements: Node.js 22+, pnpm 12, a Supabase project (the free tier is fine). A Cloudflare account is only needed to deploy.

```bash
pnpm install
cp .env.example .env      # fill in your Supabase URL, keys and DATABASE_URL
pnpm db:migrate           # create tables, policies and triggers in your database
pnpm db:seed              # optional: demo admin/member users and sample data
pnpm dev                  # http://localhost:5173 (API on :8787 behind the Vite proxy)
```

Then add `http://localhost:5173/**` to **Supabase → Authentication → URL Configuration → Redirect URLs**, sign up, and make yourself an admin:

```bash
pnpm db:promote you@example.com
```

Step-by-step instructions, including the Docker-based local Supabase option: [docs/getting-started.md](docs/getting-started.md).

## Commands

| Command                                          | What it does                                                                      |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| `pnpm dev`                                       | API in `wrangler dev` (workerd) + Vite dev server with HMR                        |
| `pnpm build`                                     | Production build of the frontend (`apps/web/dist`, served by the Worker)          |
| `pnpm test`                                      | Unit + integration tests (no Docker, no network)                                  |
| `pnpm test:e2e`                                  | Playwright end-to-end tests (starts its own servers)                              |
| `pnpm lint` / `pnpm lint:fix`                    | Biome lint + format check / autofix                                               |
| `pnpm typecheck`                                 | TypeScript across all packages                                                    |
| `pnpm deploy:staging` / `pnpm deploy:production` | Build and deploy the Worker                                                       |
| `pnpm db:start` / `pnpm db:stop`                 | Local Supabase stack (requires Docker)                                            |
| `pnpm db:generate`                               | Generate a SQL migration from Drizzle schema changes                              |
| `pnpm db:migrate`                                | Apply pending migrations with the Supabase CLI (`--dry-run`, `--yes`)             |
| `pnpm db:verify`                                 | Fail if the schema has changes without a migration; check every migration applies |
| `pnpm db:types`                                  | Generate Supabase TypeScript types for a hosted project                           |
| `pnpm db:seed`                                   | Demo users (via the Admin API) and sample data                                    |
| `pnpm db:promote <email>`                        | Grant the admin role                                                              |

## Repository layout

```
apps/
  api/            Hono API + Worker entry (wrangler.jsonc, drizzle.config.ts)
    src/modules/      Feature modules: auth, profile, projects, users, webhooks, health
    src/core/         Cross-cutting: config, errors, logging, middleware, security, http
    src/infrastructure/  Adapters: database (Drizzle), supabase, storage (R2/Supabase), cloudflare (KV, Queues, rate limit)
  web/            React SPA
    src/modules/      Feature modules: auth, dashboard, projects, users, profile
    src/app/          Router, providers, layouts
    src/components/   ui/ (shadcn) and shared/ (data table, forms, states)
packages/
  shared/         Zod schemas and types shared by API and web (API contracts)
  config/         Shared TypeScript configuration
supabase/         config.jsonc and SQL migrations (generated by Drizzle Kit)
tests/            integration/ (Vitest + PGlite) and e2e/ (Playwright)
scripts/          db.mjs (migrations, seed, verify) and check-env.mjs
docs/             Guides (see below)
```

## Documentation

- [Getting started](docs/getting-started.md): setup with a hosted or local Supabase
- [Architecture](docs/architecture.md): modules, request lifecycle, design decisions
- [Authentication and security](docs/auth-and-security.md): auth flow, JWT verification, roles, RLS, threat model
- [Database](docs/database.md): schema, migrations workflow, RLS from Workers, transactions
- [Configuration](docs/configuration.md): every environment variable and binding
- [Cloudflare](docs/cloudflare.md): Workers, Hyperdrive and the optional services
- [Deployment](docs/deployment.md): environments, CI/CD, migrations, rollback, split mode
- [Testing](docs/testing.md): what is tested where, and how
- [Adding a feature](docs/adding-a-feature.md): the end-to-end recipe
- [Costs and limits](docs/costs.md): free tiers, pricing levers, scaling notes

## Starting a new product from this template

1. Copy the repository, then rename: `name` in `apps/api/wrangler.jsonc` (and each environment), `VITE_APP_NAME`, the `<title>` in `apps/web/index.html`, `info.title` in `apps/api/src/app.ts`, and `project_id` in `supabase/config.jsonc`.
2. Create Supabase projects (staging, production) and a Cloudflare account; follow [deployment](docs/deployment.md).
3. Rebrand by editing the CSS variables in `apps/web/src/styles/globals.css`.
4. Build features as modules ([recipe](docs/adding-a-feature.md)); remove `projects` when you no longer need it as a reference.
