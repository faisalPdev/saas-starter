# Cloudflare services

The Worker needs only **Static Assets** (built in) and **Hyperdrive**. Everything else is optional: the code detects each binding at runtime and falls back to a simpler implementation when it is missing, so you enable services when you need them, not before.

| Binding          | Service               | Used for                              | Fallback without it                                                  |
| ---------------- | --------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| `ASSETS`         | Workers Static Assets | The React app                         | — (required)                                                         |
| `HYPERDRIVE`     | Hyperdrive            | Pooled Postgres connections           | `DATABASE_URL` (direct connection; fine locally, not for production) |
| `CACHE`          | Workers KV            | Dashboard stats cache (60 s)          | No cache                                                             |
| `STORAGE_BUCKET` | R2                    | Avatar uploads                        | Supabase Storage (`avatars` bucket)                                  |
| `JOBS_QUEUE`     | Queues                | Webhook processing                    | Processed after the response with `waitUntil`                        |
| `RATE_LIMITER`   | Rate Limiting         | Per-IP limits on `/api/*`             | In-memory limiter (per isolate, best effort)                         |
| cron trigger     | Cron Triggers         | Retry failed webhooks, purge old ones | Nothing runs periodically                                            |

Adapters live in `apps/api/src/infrastructure/` and are wired in `apps/api/src/dependencies.ts`. Business code only sees the interfaces.

> **Bindings are not inherited by environments.** In `wrangler.jsonc`, every binding must be declared in `env.staging` and `env.production` separately (with that environment's resource ids). The top level is used by `wrangler dev`.

## Hyperdrive (required in deployed environments)

```bash
cd apps/api
# Use the Supabase *direct* connection or *session pooler* string (port 5432)
pnpm exec wrangler hyperdrive create saas-starter-staging \
  --connection-string="postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres"
```

Put the returned id into `env.staging.hyperdrive[0].id`; repeat for production. Notes:

- Hyperdrive pools connections near your database, so a Worker can open a client per request cheaply.
- Query caching is on by default for read queries. Every query in this starter runs in a transaction (RLS) or is a write, which Hyperdrive does not cache, so results are not stale. Disable caching (`--caching-disabled`) if you add non-transactional reads that must be fresh.
- Hyperdrive and Supabase's transaction pooler both pool: point Hyperdrive at the session pooler or the direct connection, not at port 6543.

## KV cache

```bash
pnpm exec wrangler kv namespace create CACHE --env staging
```

```jsonc
"kv_namespaces": [{ "binding": "CACHE", "id": "<id>" }]
```

Used through `cached(cache, key, ttl, loader)`. KV is eventually consistent (changes can take up to ~60 s to appear in other locations), so use it for data that tolerates staleness. The projects service deletes the stats key after each write.

## R2 storage

```bash
pnpm exec wrangler r2 bucket create saas-starter-uploads-staging
```

```jsonc
"r2_buckets": [{ "binding": "STORAGE_BUCKET", "bucket_name": "saas-starter-uploads-staging" }]
```

Make the bucket readable through a custom domain or the `r2.dev` URL and set `R2_PUBLIC_URL` to it. Add the domain to `img-src` in `apps/web/public/_headers`. Uploads keep working against Supabase Storage until the binding exists.

## Queues

```bash
pnpm exec wrangler queues create saas-starter-jobs-staging
```

```jsonc
"queues": {
  "producers": [{ "binding": "JOBS_QUEUE", "queue": "saas-starter-jobs-staging" }],
  "consumers": [{ "queue": "saas-starter-jobs-staging", "max_batch_size": 10, "max_retries": 5 }]
}
```

The consumer (`queue` export in `src/index.ts`) acks successes and retries failures with backoff. Add a dead-letter queue (`dead_letter_queue`) in production. Jobs are typed in `infrastructure/cloudflare/queue.ts` and dispatched in `src/jobs.ts`; add a new job type there.

## Cron triggers

```jsonc
"triggers": { "crons": ["*/15 * * * *"] }
```

The `scheduled` export runs `runScheduledMaintenance`: retries failed webhook events (up to 5 attempts) and purges processed events older than 30 days. Test locally with `wrangler dev --test-scheduled` and `curl "http://127.0.0.1:8787/__scheduled?cron=*/15+*+*+*+*"`.

## Rate limiting

```jsonc
"ratelimits": [{ "name": "RATE_LIMITER", "namespace_id": "1001", "simple": { "limit": 300, "period": 60 } }]
```

The binding's counters are per Cloudflare location and approximate, which suits abuse protection, not billing. The in-memory fallback is per isolate and only a safety net. For login brute-force protection, rely on Supabase Auth's own rate limits (auth requests do not pass through the Worker).

## Durable Objects (not included; recipe)

Not needed by the starter. Reach for them when you need strongly consistent coordination per key: real-time collaboration rooms, WebSocket fan-out, exact per-user counters, locks.

```ts
// apps/api/src/infrastructure/cloudflare/counter.ts
import { DurableObject } from "cloudflare:workers";

export class Counter extends DurableObject {
  async increment(): Promise<number> {
    const value = ((await this.ctx.storage.get<number>("value")) ?? 0) + 1;
    await this.ctx.storage.put("value", value);
    return value;
  }
}
```

```ts
// apps/api/src/index.ts
export { Counter } from "./infrastructure/cloudflare/counter";
```

```jsonc
// wrangler.jsonc (and in each env)
"durable_objects": { "bindings": [{ "name": "COUNTER", "class_name": "Counter" }] },
"migrations": [{ "tag": "v1", "new_sqlite_classes": ["Counter"] }]
```

Add `COUNTER: DurableObjectNamespace<Counter>` to `Bindings`, wrap it in an adapter, and call `env.COUNTER.get(env.COUNTER.idFromName(key)).increment()`. Keep Postgres as the system of record.

## Observability

`observability.enabled` turns on Workers Logs. The API writes one JSON object per line (`level`, `msg`, `requestId`, `userId`, `status`, `durationMs`, …), which Workers Logs indexes for filtering. `wrangler tail --env production` streams them live. Send errors to an external tracker by calling `setErrorReporter` (`core/logging/error-reporter.ts`) at startup, e.g. with the Sentry Cloudflare SDK.
