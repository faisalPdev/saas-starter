import type { MiddlewareHandler } from "hono";
import {
  createBindingRateLimiter,
  createMemoryRateLimiter,
  type RateLimiter,
} from "../../infrastructure/cloudflare/rate-limiter";
import { errorBody } from "../errors/error-handler";
import type { AppEnv } from "../types/env";

export interface RateLimitOptions {
  /** Requests allowed per window (for the in-memory fallback; the binding uses its own config). */
  limit: number;
  windowSeconds: number;
  /** Namespaces counters so different limits do not share keys. */
  prefix: string;
}

const clientKey = (c: Parameters<MiddlewareHandler<AppEnv>>[0]) =>
  c.get("auth")?.userId ??
  c.req.header("cf-connecting-ip") ??
  c.req.header("x-forwarded-for")?.split(",")[0] ??
  "anonymous";

export function rateLimit(options: RateLimitOptions): MiddlewareHandler<AppEnv> {
  const memory = createMemoryRateLimiter(options.limit, options.windowSeconds);
  let bound: RateLimiter | undefined;

  return async (c, next) => {
    if (c.env.RATE_LIMITER && !bound) bound = createBindingRateLimiter(c.env.RATE_LIMITER, options.windowSeconds);
    const limiter = c.env.RATE_LIMITER ? (bound as RateLimiter) : memory;
    const { success, retryAfterSeconds } = await limiter.limit(`${options.prefix}:${clientKey(c)}`);
    if (!success) {
      c.header("Retry-After", String(retryAfterSeconds));
      return c.json(errorBody(c, "RATE_LIMITED", "Too many requests, please try again later"), 429);
    }
    await next();
  };
}
