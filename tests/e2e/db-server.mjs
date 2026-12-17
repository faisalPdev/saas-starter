/**
 * Docker-free Postgres for E2E tests and smoke checks: PGlite (Postgres in WASM)
 * served over the Postgres wire protocol, with the Supabase auth shim and every
 * migration applied. Not for development data: it is in-memory and single-session.
 *
 *   node tests/e2e/db-server.mjs [port]
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
// --empty: only the Supabase baseline (no migrations), e.g. to test `supabase db push`.
const empty = args.includes("--empty");
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? process.env.E2E_DB_PORT ?? 54399);

const db = new PGlite();
await db.exec(readFileSync(join(root, "tests/support/supabase-shim.sql"), "utf8"));
const migrations = join(root, "supabase/migrations");
for (const file of empty
  ? []
  : readdirSync(migrations)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
  await db.exec(readFileSync(join(migrations, file), "utf8").replaceAll("--> statement-breakpoint", ""));
}

// One connection at a time: PGlite has a single session, so concurrent
// connections would share transaction state. Others wait in a queue.
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 1 });
await server.start();
console.log(`PGlite listening on postgres://postgres@127.0.0.1:${port}/postgres`);

const shutdown = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
