# Testing

```bash
pnpm test               # unit + integration (Vitest)
pnpm test:unit
pnpm test:integration
pnpm test:e2e           # Playwright (first time: pnpm exec playwright install chromium)
pnpm db:verify          # migrations: in sync with the schema, apply cleanly on a fresh database
```

**No Docker, no network, no Supabase project is needed for any of these.** The database in tests is [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly) running the real migrations from `supabase/migrations`.

## Layers

| Layer             | Location                                                   | What it proves                                                                                                                                                                                                                                                                                                 |
| ----------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit              | `apps/*/src/**/*.test.ts`, `packages/shared/src/*.test.ts` | JWT verification (signature, issuer, audience, `alg: none`), webhook signatures, config validation, error mapping, pagination, rate limiter, shared schemas                                                                                                                                                    |
| Integration (API) | `tests/integration/*.test.ts`                              | The real Hono app (`createApp`) with real migrations, RLS, triggers and grants: auth (401s, forged/expired tokens, metadata role escalation), authorization (403 for non-admins), validation, CRUD, pagination/search/sort, admin safeguards, uploads, webhooks (signature, idempotency, retries), rate limits |
| RLS (SQL)         | `tests/integration/rls.test.ts`                            | Policies and grants directly in SQL as `anon` and `authenticated`: users cannot read/modify others' rows, cannot change their role, cannot touch `webhook_events`                                                                                                                                              |
| E2E               | `tests/e2e/*.spec.ts`                                      | Browser flows against `wrangler dev` (workerd) + Vite + a Postgres-protocol PGlite server: sign-up, sign-in, sign-out, password reset, protected routes, project CRUD, admin user management, no console errors                                                                                                |

## How the test database works

`tests/support/supabase-shim.sql` recreates the parts of Supabase that the migrations and policies depend on: the `anon`, `authenticated` and `service_role` roles, a minimal `auth.users` table, `auth.uid()` (reads `request.jwt.claims` exactly like Supabase) and Supabase's default privileges. Then every migration file is applied in order. Each test file gets a fresh in-memory database, so tests are isolated and fast (~1 s per file).

`tests/support/harness.ts` exposes `createTestContext()`:

```ts
const t = await createTestContext();
const alice = await t.createUser({ email: "alice@example.test" }); // inserts auth.users → trigger creates profile; returns a token
const res = await t.request("/api/v1/projects", { token: alice.token, method: "POST", json: { name: "A" } });
expect(res.status).toBe(201);
await t.pg.query("select …"); // direct SQL for assertions
```

Integration tokens are signed with the test HS256 secret and pass through the normal verifier (issuer, audience, expiry, role); the asymmetric JWKS path is covered by unit tests with a locally generated ES256 key. Storage, cache and the Supabase Admin API are in-memory fakes passed through the same `AppDependencies` interface used in production.

## What E2E mocks

Playwright intercepts calls to **Supabase Auth** (GoTrue) in the browser and answers with tokens signed by the API's test HS256 secret. Everything else is real: the Worker runs in workerd via `wrangler dev`, talks to Postgres over TCP, applies RLS, and the UI is the production code. Real email delivery and Supabase's own auth server are not exercised; test those manually against a staging project.

## Limits of PGlite

PGlite is real Postgres (same parser, planner, RLS), but single-connection. Behaviour that depends on concurrent connections (lock contention, `concurrently` indexes, connection pooling) is not covered. Run a manual check against a Supabase branch or staging for those.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`: lint, typecheck, unit, integration, `db:verify`, build, `wrangler deploy --dry-run`, then E2E with Chromium. Playwright reports are uploaded as artifacts on failure.

## Writing tests

- New endpoint: integration test with 401, 400 (validation), happy path, 403 (role) or 404 (other user's resource).
- New table: SQL-level RLS checks in `rls.test.ts`.
- Pure logic: a unit test next to the file (`*.test.ts`).
- Use `@example.test` emails (or let `createUser` generate one) and the harness helpers; never point tests at a real Supabase project.
