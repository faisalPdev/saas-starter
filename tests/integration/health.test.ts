import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext } from "../support/harness";

let t: TestContext;
beforeAll(async () => {
  t = await createTestContext();
});
afterAll(() => t.close());

describe("health and platform behaviour", () => {
  it("reports liveness", async () => {
    const res = await t.request("/api/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok", environment: "test" });
  });

  it("checks database readiness", async () => {
    const res = await t.request("/api/v1/health/ready");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.checks.database.status).toBe("ok");
  });

  it("sets a request id and security headers", async () => {
    const res = await t.request("/api/v1/health", { headers: { "X-Request-Id": "abc-123" } });
    expect(res.headers.get("X-Request-Id")).toBe("abc-123");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(res.headers.get("Server-Timing")).toMatch(/^app;dur=\d+/);
  });

  it("returns JSON 404s with the standard error envelope", async () => {
    const res = await t.request("/api/v1/nope");
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("NOT_FOUND");
    expect(body.error.requestId).toBeTruthy();
  });

  it("serves an OpenAPI 3.1 document covering every module", async () => {
    const res = await t.request("/api/v1/openapi.json");
    expect(res.status).toBe(200);
    const doc = await res.json();
    expect(doc.openapi).toBe("3.1.0");
    for (const path of [
      "/api/v1/health",
      "/api/v1/auth/me",
      "/api/v1/profile",
      "/api/v1/projects",
      "/api/v1/projects/{id}",
      "/api/v1/users",
      "/api/v1/users/{id}",
      "/api/v1/webhooks/{provider}",
    ]) {
      expect(doc.paths, path).toHaveProperty([path]);
    }
    expect(doc.components.schemas).toHaveProperty("Project");
    expect(doc.components.securitySchemes).toHaveProperty("bearerAuth");
  });

  it("fails closed with 503 when configuration is invalid", async () => {
    const res = await t.app.request("/api/v1/health", {}, { ...t.env, SUPABASE_URL: "not-a-url" });
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("applies CORS only for configured origins (split deployment)", async () => {
    const env = { ...t.env, ALLOWED_ORIGINS: "https://app.example.com" };
    const allowed = await t.app.request(
      "/api/v1/health",
      { method: "OPTIONS", headers: { Origin: "https://app.example.com", "Access-Control-Request-Method": "GET" } },
      env,
    );
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe("https://app.example.com");
    const denied = await t.app.request("/api/v1/health", { headers: { Origin: "https://evil.example" } }, env);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
