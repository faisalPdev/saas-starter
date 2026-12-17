/**
 * Integration test harness.
 *
 * Runs the real Hono app and the real SQL migrations against PGlite (Postgres
 * compiled to WASM, in-process), so tests need no Docker and no network.
 * Supabase-specific pieces are substituted:
 *   - `auth` schema, roles and `auth.uid()` come from supabase-shim.sql
 *   - access tokens are signed locally with the HS256 test secret
 *   - the Supabase Admin API and Storage are replaced by in-memory fakes
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { SignJWT } from "jose";
import { createApp } from "../../apps/api/src/app";
import { AppError } from "../../apps/api/src/core/errors/app-error";
import type { Bindings } from "../../apps/api/src/core/types/env";
import type { AppDependencies } from "../../apps/api/src/dependencies";
import type { CacheAdapter } from "../../apps/api/src/infrastructure/cloudflare/cache";
import { createPgliteDatabase } from "../../apps/api/src/infrastructure/database/pglite";
import type { StorageAdapter } from "../../apps/api/src/infrastructure/storage/storage";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const migrationsDir = join(root, "supabase", "migrations");

export const TEST_SUPABASE_URL = "http://supabase.test";
export const TEST_JWT_SECRET = "test-jwt-secret-with-at-least-32-characters";
export const TEST_WEBHOOK_SECRET = "test-webhook-secret";

export function testEnv(overrides: Partial<Bindings> = {}): Bindings {
  return {
    ENVIRONMENT: "test",
    APP_URL: "http://localhost:5173",
    SUPABASE_URL: TEST_SUPABASE_URL,
    SUPABASE_SECRET_KEY: "sb_secret_test",
    SUPABASE_JWT_SECRET: TEST_JWT_SECRET,
    DATABASE_URL: "pglite://memory",
    WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    LOG_LEVEL: "error",
    ...overrides,
  };
}

/** Applies the shim and every migration, exactly as the Supabase CLI would (in order). */
export async function createTestDatabase(): Promise<PGlite> {
  const pg = new PGlite();
  await pg.exec(readFileSync(join(root, "tests", "support", "supabase-shim.sql"), "utf8"));
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await pg.exec(readFileSync(join(migrationsDir, file), "utf8").replaceAll("--> statement-breakpoint", ""));
  }
  return pg;
}

export interface TestUser {
  id: string;
  email: string;
  token: string;
}

export function createMemoryStorage(): StorageAdapter & { objects: Map<string, { type: string; size: number }> } {
  const objects = new Map<string, { type: string; size: number }>();
  const base = "https://storage.test/avatars";
  return {
    provider: "supabase",
    objects,
    async put(key, body, contentType) {
      objects.set(key, { type: contentType, size: body.byteLength });
      return `${base}/${key}`;
    },
    async delete(key) {
      objects.delete(key);
    },
    keyFromUrl: (url) => (url.startsWith(`${base}/`) ? url.slice(base.length + 1) : undefined),
  };
}

export function createMemoryCache(): CacheAdapter & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  return {
    enabled: true,
    store,
    get: async <T>(key: string) => store.get(key) as T | undefined,
    set: async (key, value) => {
      store.set(key, value);
    },
    delete: async (key) => {
      store.delete(key);
    },
  };
}

export async function createTestContext(options: { env?: Partial<Bindings> } = {}) {
  const pg = await createTestDatabase();
  const db = createPgliteDatabase(pg);
  const storage = createMemoryStorage();
  const cache = createMemoryCache();
  const env = testEnv(options.env);

  // Mirrors the Supabase Admin API: inserting into auth.users fires the profile trigger.
  const authAdmin = {
    async createUser({ email, password: _password, fullName }: { email: string; password: string; fullName?: string }) {
      const existing = await pg.query("select 1 from auth.users where email = $1", [email]);
      if (existing.rows.length) throw AppError.conflict("A user with this email already exists");
      const { rows } = await pg.query<{ id: string }>(
        "insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ($1, $2, now()) returning id",
        [email, JSON.stringify(fullName ? { full_name: fullName } : {})],
      );
      return { id: rows[0]!.id };
    },
    async deleteUser(id: string) {
      const { rows } = await pg.query("delete from auth.users where id = $1 returning id", [id]);
      if (!rows.length) throw AppError.notFound("User");
    },
  };

  const deps: AppDependencies = {
    database: () => ({ db, close: async () => {} }),
    authAdmin: () => authAdmin,
    storage: () => storage,
    cache: () => cache,
  };
  const app = createApp(deps);

  let counter = 0;

  /** Signs a Supabase-shaped access token. */
  async function signToken(
    claims: Record<string, unknown> & { sub: string },
    opts: { secret?: string; expiresIn?: string; issuer?: string; audience?: string } = {},
  ) {
    return new SignJWT({ role: "authenticated", ...claims })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer(opts.issuer ?? `${TEST_SUPABASE_URL}/auth/v1`)
      .setAudience(opts.audience ?? "authenticated")
      .setIssuedAt()
      .setExpirationTime(opts.expiresIn ?? "1h")
      .sign(new TextEncoder().encode(opts.secret ?? TEST_JWT_SECRET));
  }

  /** Creates an auth user (profile via trigger) and returns a valid access token. */
  async function createUser(
    options: { role?: "user" | "admin"; email?: string; fullName?: string; metadata?: Record<string, unknown> } = {},
  ): Promise<TestUser> {
    counter++;
    const email = options.email ?? `user${counter}-${Date.now()}@example.test`;
    const metadata = { ...(options.fullName ? { full_name: options.fullName } : {}), ...options.metadata };
    const { rows } = await pg.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ($1, $2, now()) returning id",
      [email, JSON.stringify(metadata)],
    );
    const id = rows[0]!.id;
    if (options.role === "admin") await pg.query("update public.profiles set role = 'admin' where id = $1", [id]);
    const token = await signToken({ sub: id, email, user_metadata: metadata, session_id: crypto.randomUUID() });
    return { id, email, token };
  }

  /** Calls the app like a real client would. */
  function request(path: string, init: RequestInit & { token?: string; json?: unknown } = {}) {
    const headers = new Headers(init.headers);
    if (init.token) headers.set("Authorization", `Bearer ${init.token}`);
    let body = init.body;
    if (init.json !== undefined) {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(init.json);
    }
    return app.request(path, { ...init, headers, body }, env);
  }

  return { app, pg, db, env, storage, cache, deps, request, createUser, signToken, close: () => pg.close() };
}

export type TestContext = Awaited<ReturnType<typeof createTestContext>>;
