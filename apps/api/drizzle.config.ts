import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit writes SQL migrations straight into the Supabase migrations folder,
 * using Supabase-compatible timestamp prefixes. Apply them with the Supabase CLI
 * (`pnpm db:migrate`), never with `drizzle-kit push`, so there is one migration history.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/infrastructure/database/schema/index.ts",
  // DRIZZLE_OUT is only set by `pnpm db:verify` (drift check in a scratch copy).
  out: process.env.DRIZZLE_OUT ?? "../../supabase/migrations",
  schemaFilter: ["public"],
  entities: { roles: { provider: "supabase" } },
  migrations: { prefix: "supabase" },
  strict: true,
  verbose: true,
});
