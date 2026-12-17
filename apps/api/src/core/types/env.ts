import type { Fetcher, Hyperdrive, KVNamespace, Queue, R2Bucket, RateLimit } from "@cloudflare/workers-types";
import type { Role } from "@saas/shared";
import type { JWTPayload } from "jose";
import type { CacheAdapter } from "../../infrastructure/cloudflare/cache";
import type { JobQueue } from "../../infrastructure/cloudflare/queue";
import type { Database } from "../../infrastructure/database/client";
import type { StorageAdapter } from "../../infrastructure/storage/storage";
import type { AuthAdmin } from "../../infrastructure/supabase/admin";
import type { AppConfig } from "../config/env";
import type { Logger } from "../logging/logger";

/**
 * Worker bindings. Types are imported explicitly (not from ambient globals) so the
 * frontend can type-check the Hono RPC client without Workers globals leaking in.
 * Optional bindings are only present when enabled in wrangler.jsonc.
 */
export interface Bindings {
  // Vars (wrangler.jsonc "vars")
  ENVIRONMENT: string;
  APP_URL: string;
  SUPABASE_URL: string;
  ALLOWED_ORIGINS?: string;
  LOG_LEVEL?: string;
  R2_PUBLIC_URL?: string;
  // Secrets (wrangler secret put; locally the root .env)
  SUPABASE_SECRET_KEY: string;
  SUPABASE_JWT_SECRET?: string;
  DATABASE_URL?: string;
  WEBHOOK_SECRET?: string;
  // Bindings
  ASSETS?: Fetcher;
  HYPERDRIVE?: Hyperdrive;
  CACHE?: KVNamespace;
  STORAGE_BUCKET?: R2Bucket;
  JOBS_QUEUE?: Queue<unknown>;
  RATE_LIMITER?: RateLimit;
}

export interface AuthContext {
  userId: string;
  email: string;
  role: Role;
  claims: JWTPayload & { sub: string };
}

export interface Variables {
  requestId: string;
  config: AppConfig;
  logger: Logger;
  db: Database;
  authAdmin: AuthAdmin;
  storage: StorageAdapter;
  cache: CacheAdapter;
  jobs: JobQueue;
  auth: AuthContext;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
