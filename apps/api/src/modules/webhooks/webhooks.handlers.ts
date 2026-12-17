import type { Logger } from "../../core/logging/logger";
import type { Database } from "../../infrastructure/database/client";

export interface WebhookEvent {
  id: string;
  type: string;
  data?: unknown;
}

export type WebhookHandler = (event: WebhookEvent, ctx: { db: Database; logger: Logger }) => Promise<void>;

/**
 * Registry of inbound webhook providers and the event types each handles.
 * Add a provider (e.g. "stripe") with its handlers here; events with no handler
 * are stored with status "ignored". Providers not listed are rejected with 404.
 *
 * Each provider is verified with WEBHOOK_SECRET by default. If a provider signs
 * differently, give it its own verification in webhooks.service.ts.
 */
export const webhookHandlers: Record<string, Record<string, WebhookHandler>> = {
  // Connectivity check: lets you test signing and delivery end to end.
  app: {
    ping: async (event, { logger }) => {
      logger.info("Webhook ping received", { eventId: event.id });
    },
  },
};
