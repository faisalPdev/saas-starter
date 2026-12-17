import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext } from "../support/harness";

let t: TestContext;
beforeAll(async () => {
  t = await createTestContext();
});
afterAll(() => t.close());

describe("rate limiting", () => {
  it("returns 429 with Retry-After once a client exceeds the limit", async () => {
    const headers = { "cf-connecting-ip": "203.0.113.7" };
    let last = new Response();
    for (let i = 0; i < 301; i++) last = await t.request("/api/v1/health", { headers });
    expect(last.status).toBe(429);
    expect(Number(last.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await last.json()).error.code).toBe("RATE_LIMITED");

    // Other clients are unaffected.
    expect((await t.request("/api/v1/health", { headers: { "cf-connecting-ip": "203.0.113.8" } })).status).toBe(200);
  });

  it("uses the Cloudflare Rate Limiting binding when configured", async () => {
    const keys: string[] = [];
    const env = {
      ...t.env,
      RATE_LIMITER: {
        limit: async ({ key }: { key: string }) => {
          keys.push(key);
          return { success: false };
        },
      },
    };
    const res = await t.app.request(
      "/api/v1/health",
      { headers: { "cf-connecting-ip": "198.51.100.1" } },
      env as never,
    );
    expect(res.status).toBe(429);
    expect(keys).toEqual(["api:198.51.100.1"]);
  });
});
