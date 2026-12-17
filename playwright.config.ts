import { defineConfig, devices } from "@playwright/test";

/**
 * E2E: browser -> Vite (React) -> /api proxy -> wrangler dev (workerd, Hono)
 *      -> postgres.js -> PGlite wire server (real migrations + RLS).
 * Supabase Auth HTTP calls are answered by tests/e2e/support/fixtures.ts.
 * No Docker or cloud account required.
 */
const DB_PORT = 54399;
const JWT_SECRET = "e2e-jwt-secret-with-at-least-32-characters";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false, // one shared single-session database
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `node tests/e2e/db-server.mjs ${DB_PORT}`,
      port: DB_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: [
        "pnpm --filter @saas/api exec wrangler dev --port 8787 --ip 127.0.0.1 --log-level warn",
        "--var ENVIRONMENT:test",
        "--var SUPABASE_URL:http://supabase.test",
        "--var SUPABASE_SECRET_KEY:sb_secret_e2e",
        `--var SUPABASE_JWT_SECRET:${JWT_SECRET}`,
        `--var DATABASE_URL:postgres://postgres@127.0.0.1:${DB_PORT}/postgres`,
        "--var LOG_LEVEL:warn",
      ].join(" "),
      url: "http://127.0.0.1:8787/api/v1/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "pnpm --filter @saas/web exec vite --host 127.0.0.1",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        VITE_SUPABASE_URL: "http://supabase.test",
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
        VITE_APP_NAME: "SaaS Starter",
      },
    },
  ],
});
