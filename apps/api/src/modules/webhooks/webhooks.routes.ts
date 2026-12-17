import { createRoute } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { createRouter, errorResponses, jsonContent } from "../../core/http/openapi";
import type { AppEnv } from "../../core/types/env";
import * as service from "./webhooks.service";

const receivedSchema = z.object({
  data: z.object({ id: z.string(), duplicate: z.boolean() }),
});

const receiveRoute = createRoute({
  method: "post",
  path: "/{provider}",
  tags: ["Webhooks"],
  summary: "Receive a signed webhook",
  description:
    'Body: `{ id, type, data }`. Header `X-Webhook-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body">` using WEBHOOK_SECRET.',
  middleware: [bodyLimit({ maxSize: 256 * 1024 }) as MiddlewareHandler<AppEnv>] as const,
  request: {
    params: z.object({ provider: z.string().regex(/^[a-z0-9-]{1,50}$/) }),
    headers: z.object({ "x-webhook-signature": z.string().optional() }),
  },
  responses: {
    200: jsonContent(receivedSchema, "Duplicate delivery, already received"),
    202: jsonContent(receivedSchema, "Accepted for processing"),
    400: errorResponses[400],
    401: errorResponses[401],
    404: errorResponses[404],
  },
});

export const webhooksRoutes = createRouter().openapi(receiveRoute, async (c) => {
  // Signatures are computed over the exact bytes, so read the raw body.
  const rawBody = await c.req.text();
  const result = await service.receive(
    { db: c.var.db, jobs: c.var.jobs, webhookSecret: c.var.config.webhookSecret },
    c.req.valid("param").provider,
    rawBody,
    c.req.valid("header")["x-webhook-signature"],
  );
  return result.duplicate ? c.json({ data: result }, 200) : c.json({ data: result }, 202);
});
