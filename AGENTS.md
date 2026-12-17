# AGENTS.md

Guidance for AI coding agents and new contributors working in this repository.

## Project

pnpm monorepo for a SaaS starter: React SPA (`apps/web`) and Hono API (`apps/api`) deployed together as one Cloudflare Worker; Supabase for Postgres and Auth; Drizzle for schema, queries and migrations. Read [docs/architecture.md](docs/architecture.md) before structural changes.

## Commands

```bash
pnpm install
pnpm lint            # Biome (lint + format check); pnpm lint:fix to auto-fix
pnpm typecheck       # tsc in every package
pnpm test            # Vitest unit + integration (PGlite; no Docker or network)
pnpm test:e2e        # Playwright (starts its own DB, Worker and Vite)
pnpm build           # frontend build
pnpm db:generate     # Drizzle schema → SQL in supabase/migrations
pnpm db:verify       # migrations in sync with schema and apply on a fresh DB
```

Before finishing any change, run `pnpm lint && pnpm typecheck && pnpm test`. If you changed the schema, also run `pnpm db:verify`. If you changed UI flows, run `pnpm test:e2e`.

Do not run `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:promote` or `pnpm deploy:*` unless asked: they change real databases or deployments.

## Layout

```
apps/api/src/modules/<feature>/   routes (OpenAPI, thin) → service (rules, RLS) → repository (Drizzle)
apps/api/src/core/                config, errors, logging, middleware, security, http helpers
apps/api/src/infrastructure/      database schema + client, Supabase admin, storage, Cloudflare adapters
apps/web/src/modules/<feature>/   api.ts (TanStack Query hooks), pages, components
apps/web/src/components/ui/       shadcn/ui (generated)
packages/shared/src/              Zod schemas = API contracts shared by API and web
supabase/migrations/              generated + custom SQL migrations (applied by the Supabase CLI)
tests/integration, tests/e2e      API/RLS tests and browser tests
```

## Rules

**Security (non-negotiable)**

- Never read roles or permissions from JWT `user_metadata`/`raw_user_meta_data`. Roles come from `public.profiles.role`, loaded in `authenticate`.
- User-scoped database work runs inside `withRls(db, auth.claims, tx => …)` and also filters by owner. Use the privileged `db` directly only in admin routes (`requireRole("admin")`) and jobs.
- Every new table: `.enableRLS()`, policies for each operation, and a custom migration that revokes default grants from `anon`/`authenticated` and grants the minimum (see [docs/adding-a-feature.md](docs/adding-a-feature.md)).
- Secrets never go in `VITE_*` variables, `wrangler.jsonc`, or committed files. Frontend code only uses the publishable key.
- Validate all input with Zod schemas from `@saas/shared`. Do not trust IDs or owners from the request body.

**Code**

- TypeScript strict; no `any`. Biome formatting (2 spaces, 120 columns).
- Keep route handlers thin; business logic in services; services take plain dependencies, not Hono `Context`.
- Throw `AppError` (`core/errors/app-error.ts`) for expected failures; never leak internal messages in responses.
- Routers: `const router = createRouter(); router.use(authenticate); export const x = router.openapi(...).openapi(...)`. Chaining `.use()` before `.openapi()` loses RPC types. Mount new routers inside the chain in `src/app.ts`.
- Cloudflare-specific APIs only in `infrastructure/`, `dependencies.ts` and `index.ts`.
- Frontend: server state via TanStack Query hooks in `modules/<feature>/api.ts` using the typed `api` client and `unwrap`; list state in URL params; forms with React Hook Form + `zodResolver`. Add shadcn components with `pnpm dlx shadcn@latest add <name>` in `apps/web`.
- No new dependencies without a clear reason; prefer what is already installed.

**Database**

- Change `apps/api/src/infrastructure/database/schema/*`, then `pnpm db:generate`. Never edit a migration that has been applied; add a new one. Triggers, functions and grants go in custom migrations (`pnpm --filter @saas/api db:generate:custom --name <name>`).
- Keep migrations backward compatible (expand → deploy → contract); they run before the code deploys.
- Do not export `authUsers` from the schema index (Drizzle would try to create `auth.users`).

**Tests**

- Each endpoint: tests for 401, validation (400), the happy path and cross-user/role denial (403/404).
- Use `createTestContext()` from `tests/support/harness.ts`. Never point tests at a real Supabase project.

## Environment notes

- Configuration: one root `.env` (copy `.env.example`). See [docs/configuration.md](docs/configuration.md).
- The local Supabase stack (`pnpm db:start`) needs Docker. Tests and `db:verify` do not.
- Supabase CLI 3 uses `supabase/config.jsonc`.
