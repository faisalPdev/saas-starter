# Costs and limits

Prices change; check the official pricing pages ([Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/), [Supabase](https://supabase.com/pricing)) before planning. The figures below are a guide to where costs come from, not a quote.

## What you pay for

| Component        | Free tier covers                                                                    | Paid trigger                                       | Notes                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Workers requests | A daily request allowance on the free plan                                          | Exceeding it, or needing more CPU time per request | **Static asset requests are free and unlimited** and do not run the Worker; only `/api/*` calls count |
| Workers CPU      | Short CPU limit per request on free                                                 | Heavy computation                                  | Time spent waiting on the database does not count as CPU                                              |
| Hyperdrive       | Included with Workers (free plan has a daily query limit)                           | Query volume on free                               |                                                                                                       |
| KV               | Daily read/write allowance                                                          | Frequent writes                                    | Only used for stats caching here                                                                      |
| R2               | Monthly storage + operations allowance                                              | Storage volume                                     | **No egress fees**                                                                                    |
| Queues           | Included operations on paid plan                                                    | Message volume                                     | Only if enabled                                                                                       |
| Workers Logs     | Included events                                                                     | High log volume                                    | Lower `LOG_LEVEL` to `warn` if needed                                                                 |
| Supabase         | Free projects (pause after inactivity, limited DB size, built-in email rate limits) | Production use: Pro plan per project               | **Each environment is a separate project**: staging + production = 2 projects                         |
| Email (SMTP)     | —                                                                                   | Any real volume                                    | Supabase's built-in email is for development only                                                     |

## Typical stages

- **Prototype:** Cloudflare free plan + Supabase free (one project): $0. Free Supabase projects pause after a period of inactivity.
- **Launch:** Workers Paid (low fixed monthly fee) + Supabase Pro for production; staging on a free project or Pro if it must not pause; an SMTP provider.
- **Growth:** costs scale mainly with database size/compute (Supabase compute add-ons) and API request volume. Static traffic stays free.

## Keeping costs down

- Keep static assets out of the Worker path (default: `run_worker_first` only for `/api/*`).
- Cache expensive reads in KV with a TTL (see `cached()`), and keep list endpoints paginated (max 100 rows).
- Avoid N+1 queries: use joins and aggregations (see `users.repository.ts`).
- Delete old rows (the cron purges processed webhook events after 30 days).
- Resize avatars on the client or limit size (2 MB enforced) to save storage.
- Watch `Server-Timing` and logged `durationMs` to spot slow endpoints early.

## Limits that matter to this architecture

- **Worker request size and CPU time** depend on the plan; uploads are limited to 2 MB in code.
- **Subrequests per request** are limited; each database query over Hyperdrive and each Supabase Admin API call counts.
- **Supabase connection limits** depend on compute size; Hyperdrive pools connections so Worker concurrency does not exhaust them.
- **Supabase Auth email** rate limits on the built-in provider; configure SMTP before launch.
