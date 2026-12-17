import type { Queue } from "@cloudflare/workers-types";

/** Background jobs carried over Cloudflare Queues. Add new job types to this union. */
export type JobMessage = { type: "webhook.process"; webhookEventId: string };

/**
 * Job queue port. With the JOBS_QUEUE binding, jobs are sent to Cloudflare Queues
 * and handled by the `queue()` consumer in src/index.ts. Without it, jobs run
 * inline after the response via the provided `runInline` (ctx.waitUntil).
 */
export interface JobQueue {
  readonly mode: "queue" | "inline";
  enqueue(job: JobMessage): Promise<void>;
}

export function createJobQueue(
  queue: Queue<unknown> | undefined,
  runInline: (job: JobMessage) => Promise<void>,
): JobQueue {
  if (queue) {
    return {
      mode: "queue",
      enqueue: async (job) => {
        await queue.send(job, { contentType: "json" });
      },
    };
  }
  return { mode: "inline", enqueue: (job) => runInline(job) };
}
