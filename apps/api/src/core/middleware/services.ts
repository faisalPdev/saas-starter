import type { Context, MiddlewareHandler } from "hono";
import type { AppDependencies } from "../../dependencies";
import { createJobQueue } from "../../infrastructure/cloudflare/queue";
import { runJob } from "../../jobs";
import { loadConfig } from "../config/env";
import { createLogger, serializeError } from "../logging/logger";
import type { AppEnv } from "../types/env";

/**
 * Validates configuration (once per isolate) and wires per-request services
 * from the app's dependency factories. Nothing connects until first used.
 */
export function services(deps: AppDependencies): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const config = loadConfig(c.env);
    const logger = createLogger(config.logLevel, { requestId: c.get("requestId") });
    c.set("config", config);
    c.set("logger", logger);

    const database = deps.database(c.env, config);
    c.set("db", database.db);
    c.set("authAdmin", deps.authAdmin(c.env, config));
    c.set("storage", deps.storage(c.env, config));
    c.set("cache", deps.cache(c.env));
    c.set(
      "jobs",
      createJobQueue(c.env.JOBS_QUEUE, async (job) => {
        // No queue bound: run after the response, on its own connection.
        const task = runJob(deps, c.env, job, logger).catch((err) =>
          logger.error("Inline job failed", { job: job.type, ...serializeError(err) }),
        );
        await runAfterResponse(c, task);
      }),
    );

    try {
      await next();
    } finally {
      await runAfterResponse(
        c,
        database.close().catch(() => {}),
      );
    }
  };
}

/** Uses ctx.waitUntil in Workers; awaits directly where there is no ExecutionContext (tests). */
async function runAfterResponse(c: Context<AppEnv>, task: Promise<unknown>) {
  let ctx: { waitUntil(p: Promise<unknown>): void } | undefined;
  try {
    ctx = c.executionCtx;
  } catch {
    ctx = undefined;
  }
  if (ctx) ctx.waitUntil(task);
  else await task;
}
