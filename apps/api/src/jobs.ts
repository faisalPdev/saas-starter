import { loadConfig } from "./core/config/env";
import type { Logger } from "./core/logging/logger";
import type { Bindings } from "./core/types/env";
import type { AppDependencies } from "./dependencies";
import { createJobQueue, type JobMessage } from "./infrastructure/cloudflare/queue";
import { webhooksService } from "./modules/webhooks";

/** Executes one background job with its own database connection. */
export async function runJob(deps: AppDependencies, env: Bindings, job: JobMessage, logger: Logger): Promise<void> {
  const config = loadConfig(env);
  const { db, close } = deps.database(env, config);
  try {
    switch (job.type) {
      case "webhook.process":
        await webhooksService.processEvent({ db, logger }, job.webhookEventId);
        return;
      default: {
        const unknownJob: never = job.type;
        logger.warn("Unknown job type", { job: unknownJob });
      }
    }
  } finally {
    await close();
  }
}

/** Cron Trigger handler (schedule configured under "triggers" in wrangler.jsonc). */
export async function runScheduledMaintenance(deps: AppDependencies, env: Bindings, logger: Logger) {
  const config = loadConfig(env);
  const { db, close } = deps.database(env, config);
  try {
    const jobs = createJobQueue(env.JOBS_QUEUE, (job) => runJob(deps, env, job, logger));
    const retried = await webhooksService.retryFailed({ db, jobs });
    const purged = await webhooksService.purgeOld({ db });
    logger.info("Scheduled maintenance complete", { retriedWebhooks: retried, purgedWebhooks: purged });
    return { retried, purged };
  } finally {
    await close();
  }
}
