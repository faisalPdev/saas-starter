import { describe, expect, it } from "vitest";
import { signWebhook, verifyWebhookSignature } from "./webhook-signature";

describe("webhook signatures", () => {
  const secret = "s3cret";
  const body = '{"id":"1","type":"ping"}';

  it("round-trips", async () => {
    expect(await verifyWebhookSignature(secret, body, await signWebhook(secret, body))).toBe(true);
  });

  it("fails for a modified body, wrong secret or missing header", async () => {
    const sig = await signWebhook(secret, body);
    expect(await verifyWebhookSignature(secret, `${body} `, sig)).toBe(false);
    expect(await verifyWebhookSignature("other", body, sig)).toBe(false);
    expect(await verifyWebhookSignature(secret, body, undefined)).toBe(false);
    expect(await verifyWebhookSignature(secret, body, "garbage")).toBe(false);
  });

  it("enforces the timestamp tolerance", async () => {
    const sig = await signWebhook(secret, body, 1_000);
    expect(await verifyWebhookSignature(secret, body, sig, 300, 1_200)).toBe(true);
    expect(await verifyWebhookSignature(secret, body, sig, 300, 1_400)).toBe(false);
  });
});
