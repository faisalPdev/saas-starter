import type { SupabaseClient } from "@supabase/supabase-js";
import { type AppConfig, ConfigError } from "./core/config/env";
import type { Bindings } from "./core/types/env";
import { type CacheAdapter, createKvCache, noopCache } from "./infrastructure/cloudflare/cache";
import { createDatabase, type DatabaseHandle } from "./infrastructure/database/client";
import { createR2Storage } from "./infrastructure/storage/r2";
import type { StorageAdapter } from "./infrastructure/storage/storage";
import { createSupabaseStorage } from "./infrastructure/storage/supabase";
import { type AuthAdmin, createServiceClient, createSupabaseAuthAdmin } from "./infrastructure/supabase/admin";

/**
 * Factories for every external dependency. The Worker uses the defaults below;
 * tests (and alternative runtimes) pass their own to `createApp`.
 */
export interface AppDependencies {
  database(env: Bindings, config: AppConfig): DatabaseHandle;
  authAdmin(env: Bindings, config: AppConfig): AuthAdmin;
  storage(env: Bindings, config: AppConfig): StorageAdapter;
  cache(env: Bindings): CacheAdapter;
}

// The service client keeps no session, so one instance per isolate is safe to reuse.
let serviceClient: { key: string; client: SupabaseClient } | undefined;
function getServiceClient(config: AppConfig): SupabaseClient {
  const key = `${config.supabaseUrl}|${config.supabaseSecretKey}`;
  if (serviceClient?.key !== key) {
    serviceClient = { key, client: createServiceClient(config.supabaseUrl, config.supabaseSecretKey) };
  }
  return serviceClient.client;
}

export const defaultDependencies: AppDependencies = {
  database(env, config) {
    // Hyperdrive (pooled, cached) on Cloudflare; DATABASE_URL as a fallback.
    const connectionString = env.HYPERDRIVE?.connectionString ?? config.databaseUrl;
    if (!connectionString) throw new ConfigError(["Configure a HYPERDRIVE binding or DATABASE_URL"]);
    return createDatabase(connectionString);
  },
  authAdmin(_env, config) {
    return createSupabaseAuthAdmin(getServiceClient(config));
  },
  storage(env, config) {
    if (env.STORAGE_BUCKET) {
      if (!config.r2PublicUrl) throw new ConfigError(["R2_PUBLIC_URL is required when STORAGE_BUCKET is bound"]);
      return createR2Storage(env.STORAGE_BUCKET, config.r2PublicUrl);
    }
    return createSupabaseStorage(getServiceClient(config), config.supabaseUrl);
  },
  cache(env) {
    return env.CACHE ? createKvCache(env.CACHE) : noopCache;
  },
};
