import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types/env";

/** One structured access-log line per request, with latency for basic performance monitoring. */
export const requestLogger: MiddlewareHandler<AppEnv> = async (c, next) => {
  const start = performance.now();
  await next();
  const durationMs = Math.round(performance.now() - start);
  c.header("Server-Timing", `app;dur=${durationMs}`);
  const logger = c.get("logger");
  if (!logger) return;
  const status = c.res.status;
  const fields = {
    method: c.req.method,
    path: c.req.path,
    status,
    durationMs,
    userId: c.get("auth")?.userId,
  };
  if (status >= 500) logger.error("request", fields);
  else if (durationMs > 1000) logger.warn("slow request", fields);
  else logger.info("request", fields);
};
