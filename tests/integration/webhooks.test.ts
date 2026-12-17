import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLogger } from "../../apps/api/src/core/logging/logger";
import { signWebhook } from "../../apps/api/src/core/security/webhook-signature";
import { runScheduledMaintenance } from "../../apps/api/src/jobs";
import { createTestContext, TEST_WEBHOOK_SECRET, type TestContext } from "../support/harness";

let t: TestContext;
beforeAll(async () => {
  t = await createTestContext();
});
afterAll(() => t.close());

async function send(provider: string, event: unknown, signature?: string) {
  const body = JSON.stringify(event);
  return t.request(`/api/v1/webhooks/${provider}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Webhook-Signature": signature ?? (await signWebhook(TEST_WEBHOOK_SECRET, body)),
    },
    body,
  });
}

const status = async (eventId: string) =>
  (
    await t.pg.query<{ status: string; attempts: number }>(
      "select status, attempts from public.webhook_events where event_id = $1",
      [eventId],
    )
  ).rows[0];

describe("webhooks", () => {
  it("rejects missing or invalid signatures", async () => {
    expect((await send("app", { id: "e0", type: "ping" }, "t=1,v1=deadbeef")).status).toBe(401);
    const res = await t.request("/api/v1/webhooks/app", { method: "POST", body: "{}" });
    expect(res.status).toBe(401);
  });

  it("rejects stale timestamps (replay protection)", async () => {
    const body = JSON.stringify({ id: "old", type: "ping" });
    const stale = await signWebhook(TEST_WEBHOOK_SECRET, body, Math.floor(Date.now() / 1000) - 3600);
    expect((await send("app", { id: "old", type: "ping" }, stale)).status).toBe(401);
  });

  it("rejects unknown providers", async () => {
    expect((await send("unknown", { id: "e1", type: "ping" })).status).toBe(404);
  });

  it("validates the payload envelope", async () => {
    expect((await send("app", { type: "ping" })).status).toBe(400);
  });

  it("accepts, processes inline, and stays idempotent", async () => {
    const first = await send("app", { id: "evt_1", type: "ping", data: {} });
    expect(first.status).toBe(202);
    expect((await first.json()).data.duplicate).toBe(false);
    expect(await status("evt_1")).toEqual({ status: "processed", attempts: 1 });

    const again = await send("app", { id: "evt_1", type: "ping", data: {} });
    expect(again.status).toBe(200);
    expect((await again.json()).data.duplicate).toBe(true);
    expect(await status("evt_1")).toEqual({ status: "processed", attempts: 1 });
  });

  it("marks events without a handler as ignored", async () => {
    await send("app", { id: "evt_2", type: "unhandled.type" });
    expect((await status("evt_2"))?.status).toBe("ignored");
  });

  it("returns 503 when no webhook secret is configured", async () => {
    const body = JSON.stringify({ id: "x", type: "ping" });
    const res = await t.app.request(
      "/api/v1/webhooks/app",
      { method: "POST", body, headers: { "X-Webhook-Signature": await signWebhook("whatever", body) } },
      { ...t.env, WEBHOOK_SECRET: undefined },
    );
    expect(res.status).toBe(503);
  });
});

describe("scheduled maintenance (cron)", () => {
  it("retries failed events and purges old settled ones", async () => {
    await t.pg.query(`
      insert into public.webhook_events (provider, event_id, event_type, payload, status, attempts, received_at) values
        ('app', 'failed_1', 'ping', '{"id":"failed_1","type":"ping"}', 'failed', 1, now()),
        ('app', 'exhausted', 'ping', '{"id":"exhausted","type":"ping"}', 'failed', 5, now()),
        ('app', 'old_done', 'ping', '{"id":"old_done","type":"ping"}', 'processed', 1, now() - interval '40 days'),
        ('app', 'recent_done', 'ping', '{"id":"recent_done","type":"ping"}', 'processed', 1, now())`);

    const result = await runScheduledMaintenance(t.deps, t.env, createLogger("error"));
    expect(result).toEqual({ retried: 1, purged: 1 });
    expect(await status("failed_1")).toEqual({ status: "processed", attempts: 2 });
    expect((await status("exhausted"))?.status).toBe("failed");
    expect(await status("old_done")).toBeUndefined();
    expect(await status("recent_done")).toBeDefined();
  });
});
