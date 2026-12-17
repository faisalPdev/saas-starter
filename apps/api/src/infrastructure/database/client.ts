import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as relations from "./relations";
import * as tables from "./schema";

export const schema = { ...tables, ...relations };
export type Schema = typeof schema;

/** Driver-agnostic Drizzle database (postgres.js in Workers, PGlite in tests). */
export type Database = PgDatabase<PgQueryResultHKT, Schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Anything queries can run on: the root database or an open transaction. */
export type Executor = Database | Transaction;

export interface DatabaseHandle {
  db: Database;
  /** Release connections once the response has been sent. */
  close: () => Promise<void>;
}

/**
 * Creates a per-request client. With Hyperdrive, connection pooling happens in
 * Cloudflare's network, so a small per-request client is the recommended pattern.
 * `postgres()` is lazy: no connection is opened until the first query.
 */
export function createDatabase(connectionString: string): DatabaseHandle {
  const client = postgres(connectionString, {
    max: 5,
    // Avoids an extra round-trip per connection; Hyperdrive caches prepared statements.
    fetch_types: false,
    connect_timeout: 10,
  });
  return {
    db: drizzle(client, { schema }) as unknown as Database,
    close: () => client.end({ timeout: 5 }),
  };
}

export interface RlsClaims {
  sub: string;
  role?: string;
  [claim: string]: unknown;
}

/**
 * Runs `fn` in a transaction scoped to an authenticated Supabase user so that
 * PostgreSQL Row Level Security applies.
 *
 * The Worker connects as a privileged role (via Hyperdrive), so Supabase's usual
 * JWT-to-role mapping does NOT happen automatically. This explicitly:
 *   1. sets `request.jwt.claims` (read by `auth.uid()` / `auth.jwt()`), and
 *   2. switches to the `authenticated` role for the rest of the transaction.
 * Both are `local`, so they end with the transaction and never leak to other
 * requests sharing the pooled connection.
 *
 * Only pass claims from a JWT that has already been verified.
 */
export async function withRls<T>(db: Database, claims: RlsClaims, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`
      select
        set_config('request.jwt.claims', ${JSON.stringify({ ...claims, role: "authenticated" })}, true),
        set_config('request.jwt.claim.sub', ${claims.sub}, true)
    `);
    await tx.execute(sql`set local role authenticated`);
    return fn(tx);
  });
}
