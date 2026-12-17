#!/usr/bin/env node
/**
 * Preflight for `pnpm dev`: makes sure the root .env exists and is sane, so
 * misconfiguration shows up as a clear message instead of a runtime error.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const file = new URL("../.env", import.meta.url);
if (!existsSync(file)) {
  console.error(
    "\n  Missing .env. Create it with:\n\n    cp .env.example .env\n\n  then fill in your Supabase values (see docs/getting-started.md).\n",
  );
  process.exit(1);
}

const env = parseEnv(readFileSync(file, "utf8"));
const required = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "DATABASE_URL",
  "APP_URL",
];
const missing = required.filter((k) => !env[k]?.trim());
const problems = missing.map((k) => `${k} is empty`);

// Anything prefixed VITE_ is shipped to every browser.
for (const [key, value] of Object.entries(env)) {
  if (!key.startsWith("VITE_") || !value) continue;
  const jwtRole = (() => {
    try {
      return JSON.parse(Buffer.from(value.split(".")[1] ?? "", "base64url").toString()).role;
    } catch {
      return undefined;
    }
  })();
  if (value.startsWith("sb_secret_") || jwtRole === "service_role") {
    problems.push(`${key} contains a SECRET key. Secrets must never use the VITE_ prefix.`);
  }
}
if (env.SUPABASE_URL && env.VITE_SUPABASE_URL && env.SUPABASE_URL !== env.VITE_SUPABASE_URL) {
  problems.push("SUPABASE_URL and VITE_SUPABASE_URL point to different projects");
}

if (problems.length) {
  console.error(`\n  .env needs attention:\n${problems.map((p) => `   - ${p}`).join("\n")}\n`);
  process.exit(1);
}
