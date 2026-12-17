# Architecture

## Shape

A **modular monolith** in a pnpm monorepo, deployed as **one Cloudflare Worker**:

```
                    ┌────────────────────── Cloudflare Worker ───────────────────────┐
Browser ──request──►│ Static Assets (apps/web/dist)   matched files never run code     │
                    │ /api/*  → Hono app (apps/api)                                    │
                    │           middleware → feature route → service → repository     │
                    └──────────────────────────────┬─────────────────────────────────┘
                                                   │ postgres.js over Hyperdrive (pooled)
                                                   ▼
                                       Supabase Postgres (RLS, triggers)
Supabase Auth ── issues JWTs to the browser; the API verifies them locally (JWKS) ──┘
```

Why one Worker: one deploy, one origin (no CORS, cookies and CSP stay simple), free static asset serving, and the API and UI always ship the same contract version. The same code also runs in **split mode** (frontend and API on separate origins); see [deployment](deployment.md#split-deployment-mode).

## Packages

| Package        | Role                                                                 | Depends on                                           |
| -------------- | -------------------------------------------------------------------- | ---------------------------------------------------- |
| `@saas/shared` | Zod schemas and types for API contracts (requests, responses, enums) | zod                                                  |
| `@saas/api`    | Hono app, Worker entry, Drizzle schema, migrations config            | shared                                               |
| `@saas/web`    | React SPA                                                            | shared, **types only** from api (`@saas/api/client`) |
| `@saas/config` | tsconfig base                                                        | —                                                    |
| `@saas/tests`  | Integration and E2E tests                                            | api, shared                                          |

Dependency direction is one-way (`web → shared ← api`, `web ⇢ api` for types). There is no `packages/ui`: with a single frontend, shadcn components live in `apps/web/src/components/ui`. Extract a package only when a second app needs them.

## Backend layers (`apps/api/src`)

```
modules/<feature>/
  <feature>.routes.ts      OpenAPI route definitions + thin handlers (validate → call service → respond)
  <feature>.service.ts     Business rules, authorization decisions, RLS scoping, cache invalidation
  <feature>.repository.ts  Drizzle queries (only where queries are non-trivial)
  <feature>.schema.ts      OpenAPI component names for the shared Zod schemas
  index.ts                 Public surface of the module
core/            Cross-cutting, feature-agnostic: config, errors, logging, middleware, security, http helpers
infrastructure/  Adapters to the outside world: database, supabase, storage, cloudflare (KV, Queues, rate limit)
app.ts           Composes middleware and modules; exports AppType for Hono RPC
dependencies.ts  Factories for every external dependency (swapped in tests)
jobs.ts          Background job runner (queue consumer, cron)
index.ts         Worker entry: fetch, scheduled, queue
```

Rules of thumb:

- Route handlers stay thin. No SQL in routes, no `Context` in services.
- Services receive plain dependencies (`db`, `auth`, `cache`, …), so they are testable and runtime-agnostic.
- Repositories exist where queries are reused or complex (`projects`, `users`). Simple one-off queries can live in the service (`profile`). No generic base repository.
- Modules do not import each other's internals. Shared code goes to `core/` (technical) or `@saas/shared` (contracts).
- Cloudflare-specific APIs are only touched in `infrastructure/` and `index.ts`. Business code sees interfaces (`CacheAdapter`, `StorageAdapter`, `JobQueue`), which keeps a move to another runtime contained.

## Request lifecycle

1. **Static assets**: Cloudflare serves matching files directly; `run_worker_first: ["/api/*"]` ensures only API calls run the Worker. Unknown non-API paths get `index.html` (SPA routing).
2. `requestId`: honours an incoming `X-Request-Id` or creates one; echoed in responses and error bodies.
3. `secureHeaders`: CSP, nosniff, frame options, etc. (static assets get theirs from `apps/web/public/_headers`).
4. `cors`: only when `ALLOWED_ORIGINS` is set (split mode).
5. `services`: validates configuration once per isolate (fails closed with 503), creates the per-request DB client (lazy), logger, adapters; closes the DB client after the response via `waitUntil`.
6. `requestLogger`: one JSON line per request with status, latency, user id; adds `Server-Timing`.
7. `rateLimit`: Cloudflare Rate Limiting binding if configured, else an in-memory limiter.
8. Route: `authenticate` (JWT → user id → role from `profiles`), `requireRole`, Zod validation (400 with field errors on failure), handler.
9. Errors: `AppError` → its status; Zod → 400; Postgres unique/FK/check/privilege violations → 409/400/400/403; anything else → 500 with the request id (details only in logs).

## Response format

```jsonc
// Single resource                       // List
{ "data": { ... } }                      { "data": [ ... ], "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 } }

// Error (every non-2xx)
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request", "details": { "fieldErrors": { "name": ["Required"] } }, "requestId": "…" } }
```

`DELETE` returns `204` with no body.

## Frontend structure (`apps/web/src`)

```
app/router       Route table: public auth routes, RequireAuth → AppLayout → lazy feature pages, RequireRole for admin
app/providers    Theme, TanStack Query, auth session, tooltips, toasts
app/layouts      AppLayout (sidebar + top bar + mobile sheet), AuthLayout
modules/<feature>/api.ts   Query/mutation hooks calling the typed RPC client
modules/<feature>/pages|components|hooks
components/ui    shadcn/ui (generated; edit freely)
components/shared  Data table, pagination, search, form fields, confirm dialog, states
lib/             env (validated), auth client, API client, query client, formatting
```

State: server state lives in TanStack Query; list state (page, search, sort, filters) lives in the URL; auth session in a small React context. There is no global store.

## Type-safe API calls

The API exports `AppType` from the chained Hono app. The web app imports only its type:

```ts
const { data, meta } = await unwrap(api.api.v1.projects.$get({ query: { page: 2, status: "active" } }));
//      ^ Project[]  ^ PaginationMeta — renaming a field in the API breaks the web build
```

`unwrap` returns the typed success body or throws `ApiRequestError` (status, code, field errors, request id).

## Decisions and trade-offs

| Decision                                                  | Why                                                                                                          | Trade-off                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Auth in the browser via Supabase, data via our API        | Supabase handles email flows and sessions; the API keeps business logic, validation and auditing server-side | Two network targets (Supabase Auth and the API)                         |
| JWT verified locally (JWKS), role from DB                 | No auth round-trip per request; roles change instantly and cannot be forged                                  | One indexed lookup per authenticated request                            |
| Drizzle + direct Postgres instead of supabase-js data API | Transactions, joins, aggregations, typed SQL, portable                                                       | RLS context must be set explicitly (done by `withRls`)                  |
| RLS + explicit owner filters                              | Defence in depth: a bug in a service cannot leak another user's rows                                         | Slight duplication in queries                                           |
| Per-request DB client                                     | Recommended pattern with Hyperdrive (pooling is done by Hyperdrive)                                          | Client setup cost per request (small)                                   |
| `@supabase/auth-js` in the browser                        | Only auth is needed client-side; saves ~400 kB of source vs the full client                                  | Add `@supabase/supabase-js` if you want Realtime/Storage in the browser |
