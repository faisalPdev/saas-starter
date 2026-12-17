import { createRoute } from "@hono/zod-openapi";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { createRouter, jsonContent } from "../../core/http/openapi";

const livenessSchema = z.object({
  status: z.literal("ok"),
  environment: z.string(),
  timestamp: z.string(),
});

const readinessSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  checks: z.object({
    database: z.object({ status: z.enum(["ok", "error"]), latencyMs: z.number() }),
  }),
});

const liveRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["Health"],
  summary: "Liveness check (no dependencies)",
  responses: { 200: jsonContent(livenessSchema, "Service is running") },
});

const readyRoute = createRoute({
  method: "get",
  path: "/ready",
  tags: ["Health"],
  summary: "Readiness check (verifies database connectivity)",
  responses: {
    200: jsonContent(readinessSchema, "All dependencies reachable"),
    503: jsonContent(readinessSchema, "A dependency is unavailable"),
  },
});

export const healthRoutes = createRouter()
  .openapi(liveRoute, (c) =>
    c.json(
      { status: "ok" as const, environment: c.get("config").environment, timestamp: new Date().toISOString() },
      200,
    ),
  )
  .openapi(readyRoute, async (c) => {
    const start = performance.now();
    let ok = true;
    try {
      await c.get("db").execute(sql`select 1`);
    } catch (err) {
      ok = false;
      c.get("logger").error("Readiness: database check failed", { errorMessage: String(err) });
    }
    const latencyMs = Math.round(performance.now() - start);
    const body = {
      status: ok ? ("ok" as const) : ("degraded" as const),
      checks: { database: { status: ok ? ("ok" as const) : ("error" as const), latencyMs } },
    };
    return ok ? c.json(body, 200) : c.json(body, 503);
  });
