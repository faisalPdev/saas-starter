import type { ExecutionContext, MessageBatch, ScheduledController } from "@cloudflare/workers-types";
import { createApp } from "./app";
import { createLogger, serializeError } from "./core/logging/logger";
import type { Bindings } from "./core/types/env";
import { defaultDependencies } from "./dependencies";
import type { JobMessage } from "./infrastructure/cloudflare/queue";
import { runJob, runScheduledMaintenance } from "./jobs";

const app = createApp();
type LogLevel = Parameters<typeof createLogger>[0];

/**
 * Worker entry point. Static assets (the React app) are served by Workers Static
 * Assets before this code runs; only /api/* requests reach `fetch`
 * (see "run_worker_first" in wrangler.jsonc).
 */
export default {
  fetch: app.fetch,

  /** Cron Triggers (optional; see "triggers" in wrangler.jsonc). */
  async scheduled(controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    const logger = createLogger(env.LOG_LEVEL as LogLevel, { cron: controller.cron });
    ctx.waitUntil(
      runScheduledMaintenance(defaultDependencies, env, logger).catch((err) =>
        logger.error("Scheduled maintenance failed", serializeError(err)),
      ),
    );
  },

  /** Queue consumer (optional; see "queues" in wrangler.jsonc). Failed messages are retried with backoff. */
  async queue(batch: MessageBatch<JobMessage>, env: Bindings) {
    const logger = createLogger(env.LOG_LEVEL as LogLevel, { queue: batch.queue });
    for (const message of batch.messages) {
      try {
        await runJob(defaultDependencies, env, message.body, logger);
        message.ack();
      } catch (err) {
        logger.error("Job failed, will retry", {
          messageId: message.id,
          attempts: message.attempts,
          ...serializeError(err),
        });
        message.retry({ delaySeconds: Math.min(300, 2 ** message.attempts * 5) });
      }
    }
  },
};
