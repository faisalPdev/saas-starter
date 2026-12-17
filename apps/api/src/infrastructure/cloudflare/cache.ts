import type { KVNamespace } from "@cloudflare/workers-types";

/**
 * Small cache port. Backed by Workers KV when the CACHE binding exists,
 * otherwise a no-op (every read is a miss), so callers never branch on it.
 *
 * KV is eventually consistent (writes can take up to ~60s to reach other
 * locations) and the minimum TTL is 60s: use it for data where brief
 * staleness is acceptable, never for authorization decisions.
 */
export interface CacheAdapter {
  readonly enabled: boolean;
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export function createKvCache(kv: KVNamespace, prefix = "cache:"): CacheAdapter {
  return {
    enabled: true,
    async get<T>(key: string) {
      return ((await kv.get(prefix + key, "json")) as T | null) ?? undefined;
    },
    async set(key, value, ttlSeconds) {
      await kv.put(prefix + key, JSON.stringify(value), { expirationTtl: Math.max(60, ttlSeconds) });
    },
    async delete(key) {
      await kv.delete(prefix + key);
    },
  };
}

export const noopCache: CacheAdapter = {
  enabled: false,
  get: async () => undefined,
  set: async () => {},
  delete: async () => {},
};

/** Swallows cache failures: a cache outage must not fail the request. */
export async function cached<T>(
  cache: CacheAdapter,
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
): Promise<T> {
  if (!cache.enabled) return load();
  const hit = await cache.get<T>(key).catch(() => undefined);
  if (hit !== undefined) return hit;
  const value = await load();
  await cache.set(key, value, ttlSeconds).catch(() => {});
  return value;
}
