import type { RateLimit } from "@cloudflare/workers-types";

export interface RateLimiter {
  limit(key: string): Promise<{ success: boolean; retryAfterSeconds: number }>;
}

/**
 * Cloudflare Rate Limiting binding (configured in wrangler.jsonc). Counters are
 * kept per Cloudflare location, which is the intended trade-off for abuse protection.
 */
export function createBindingRateLimiter(binding: RateLimit, periodSeconds: number): RateLimiter {
  return {
    async limit(key) {
      const { success } = await binding.limit({ key });
      return { success, retryAfterSeconds: periodSeconds };
    },
  };
}

/**
 * Fallback fixed-window limiter held in isolate memory. Best effort only: each
 * isolate counts separately. Enable the RATE_LIMITER binding in production.
 */
export function createMemoryRateLimiter(limit: number, windowSeconds: number, maxKeys = 10_000): RateLimiter {
  const windows = new Map<string, { count: number; resetAt: number }>();
  return {
    async limit(key) {
      const now = Date.now();
      let w = windows.get(key);
      if (!w || w.resetAt <= now) {
        if (windows.size >= maxKeys) {
          for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
          if (windows.size >= maxKeys) windows.clear();
        }
        w = { count: 0, resetAt: now + windowSeconds * 1000 };
        windows.set(key, w);
      }
      w.count++;
      return { success: w.count <= limit, retryAfterSeconds: Math.ceil((w.resetAt - now) / 1000) };
    },
  };
}
