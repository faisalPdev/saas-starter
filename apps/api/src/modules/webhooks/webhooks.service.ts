import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "../../core/errors/app-error";
import type { Logger } from "../../core/logging/logger";
import { serializeError } from "../../core/logging/logger";
import { verifyWebhookSignature } from "../../core/security/webhook-signature";
import type { JobQueue } from "../../infrastructure/cloudflare/queue";
import type { Database } from "../../infrastructure/database/client";
import { webhookEvents } from "../../infrastructure/database/schema";
import { webhookHandlers } from "./webhooks.handlers";

export const MAX_WEBHOOK_ATTEMPTS = 5;
export const WEBHOOK_RETENTION_DAYS = 30;

const envelopeSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.string().min(1).max(200),
  data: z.unknown().optional(),
});

/**
 * Verifies, stores (idempotently) and schedules an inbound webhook.
 * Returns `duplicate: true` when the event id was already received, so senders
 * that retry get a 2xx without the event being processed twice.
 */
export async function receive(
  ctx: { db: Database; jobs: JobQueue; webhookSecret: string | undefined },
  provider: string,
  rawBody: string,
  signature: string | undefined,
): Promise<{ id: string; duplicate: boolean }> {
  if (!webhookHandlers[provider]) throw AppError.notFound("Webhook provider");
  if (!ctx.webhookSecret) throw new AppError("SERVICE_UNAVAILABLE", "Webhooks are not configured");
  if (!(await verifyWebhookSignature(ctx.webhookSecret, rawBody, signature))) {
    throw AppError.unauthorized("Invalid webhook signature");
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    throw AppError.badRequest("Body must be JSON");
  }
  const parsed = envelopeSchema.safeParse(json);
  if (!parsed.success) throw new AppError("VALIDATION_ERROR", "Invalid webhook payload", z.flattenError(parsed.error));
  const event = parsed.data;

  const [inserted] = await ctx.db
    .insert(webhookEvents)
    .values({ provider, eventId: event.id, eventType: event.type, payload: json as object })
    .onConflictDoNothing({ target: [webhookEvents.provider, webhookEvents.eventId] })
    .returning({ id: webhookEvents.id });

  if (!inserted) {
    const [existing] = await ctx.db
      .select({ id: webhookEvents.id })
      .from(webhookEvents)
      .where(and(eq(webhookEvents.provider, provider), eq(webhookEvents.eventId, event.id)));
    return { id: existing?.id ?? "", duplicate: true };
  }

  await ctx.jobs.enqueue({ type: "webhook.process", webhookEventId: inserted.id });
  return { id: inserted.id, duplicate: false };
}

/** Processes a stored event. Throws on handler failure so queue consumers can retry. */
export async function processEvent(ctx: { db: Database; logger: Logger }, webhookEventId: string): Promise<void> {
  // Claim the event atomically so concurrent deliveries cannot double-process.
  const [event] = await ctx.db
    .update(webhookEvents)
    .set({ attempts: sql`${webhookEvents.attempts} + 1` })
    .where(and(eq(webhookEvents.id, webhookEventId), inArray(webhookEvents.status, ["pending", "failed"])))
    .returning();
  if (!event) return; // already processed or ignored

  const payload = envelopeSchema.parse(event.payload);
  const handler = webhookHandlers[event.provider]?.[event.eventType];
  const logger = ctx.logger.child({ webhookEventId, provider: event.provider, eventType: event.eventType });

  if (!handler) {
    await ctx.db
      .update(webhookEvents)
      .set({ status: "ignored", processedAt: new Date() })
      .where(eq(webhookEvents.id, webhookEventId));
    logger.info("Webhook ignored: no handler");
    return;
  }

  try {
    await handler(payload, { db: ctx.db, logger });
    await ctx.db
      .update(webhookEvents)
      .set({ status: "processed", processedAt: new Date(), lastError: null })
      .where(eq(webhookEvents.id, webhookEventId));
  } catch (err) {
    await ctx.db
      .update(webhookEvents)
      .set({ status: "failed", lastError: err instanceof Error ? err.message : String(err) })
      .where(eq(webhookEvents.id, webhookEventId));
    logger.error("Webhook handler failed", serializeError(err));
    throw err;
  }
}

/** Cron: re-schedule failed events that still have attempts left. */
export async function retryFailed(ctx: { db: Database; jobs: JobQueue }, limit = 50): Promise<number> {
  const failed = await ctx.db
    .select({ id: webhookEvents.id })
    .from(webhookEvents)
    .where(and(eq(webhookEvents.status, "failed"), lt(webhookEvents.attempts, MAX_WEBHOOK_ATTEMPTS)))
    .limit(limit);
  for (const { id } of failed) await ctx.jobs.enqueue({ type: "webhook.process", webhookEventId: id });
  return failed.length;
}

/** Cron: delete settled events past the retention window. */
export async function purgeOld(ctx: { db: Database }, retentionDays = WEBHOOK_RETENTION_DAYS): Promise<number> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const deleted = await ctx.db
    .delete(webhookEvents)
    .where(and(inArray(webhookEvents.status, ["processed", "ignored"]), lt(webhookEvents.receivedAt, cutoff)))
    .returning({ id: webhookEvents.id });
  return deleted.length;
}
