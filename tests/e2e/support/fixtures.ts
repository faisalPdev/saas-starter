/**
 * E2E fixtures.
 *
 * Real: browser, React app (Vite), Hono API in workerd (wrangler dev), Postgres
 * (PGlite over the wire protocol) with the real migrations and RLS.
 * Simulated: the Supabase Auth HTTP API (GoTrue). Its endpoints are intercepted
 * in the browser and answered like GoTrue would, writing users to `auth.users`
 * (so the profile trigger runs) and issuing access tokens the API verifies.
 */
import { test as base, expect, type Page, type Route } from "@playwright/test";
import { SignJWT } from "jose";
import postgres from "postgres";

export const E2E = {
  dbUrl: `postgres://postgres@127.0.0.1:${process.env.E2E_DB_PORT ?? 54399}/postgres`,
  supabaseUrl: "http://supabase.test",
  jwtSecret: "e2e-jwt-secret-with-at-least-32-characters",
};

/** Short-lived connections: the PGlite server accepts one connection at a time. */
export async function withDb<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(E2E.dbUrl, { max: 1, fetch_types: false, idle_timeout: 1 });
  try {
    return await fn(sql);
  } finally {
    await sql.end({ timeout: 1 });
  }
}

export interface E2EUser {
  id: string;
  email: string;
  password: string;
  fullName: string;
}

let seq = 0;
const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}-${++seq}@e2e.test`;

/** Creates a confirmed user directly in the database (as the Supabase Admin API would). */
export async function createUser(opts: { role?: "user" | "admin"; fullName?: string } = {}): Promise<E2EUser> {
  const email = uniqueEmail(opts.role ?? "user");
  const fullName = opts.fullName ?? "E2E User";
  const id = await withDb(async (sql) => {
    const [row] = await sql<{ id: string }[]>`
      insert into auth.users (email, raw_user_meta_data, email_confirmed_at)
      values (${email}, ${JSON.stringify({ full_name: fullName })}::text::jsonb, now())
      returning id`;
    if (opts.role === "admin") await sql`update public.profiles set role = 'admin' where id = ${row!.id}`;
    return row!.id;
  });
  return { id, email, password: "Passw0rd!", fullName };
}

async function accessToken(user: { id: string; email: string }) {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    role: "authenticated",
    aal: "aal1",
    session_id: crypto.randomUUID(),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(`${E2E.supabaseUrl}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(E2E.jwtSecret));
}

const gotrueUser = (u: { id: string; email: string; fullName?: string | null; confirmed?: boolean }) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  email: u.email,
  email_confirmed_at: u.confirmed === false ? null : new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: u.fullName ?? null },
  identities: [],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});

async function session(user: E2EUser) {
  const expiresIn = 3600;
  return {
    access_token: await accessToken(user),
    token_type: "bearer",
    expires_in: expiresIn,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    refresh_token: crypto.randomUUID(),
    user: gotrueUser(user),
  };
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

/**
 * Answers Supabase Auth requests. `users` is the set of accounts that can sign in
 * with their password; sign-ups are inserted into auth.users and require email confirmation.
 */
export async function mockSupabaseAuth(page: Page, users: E2EUser[] = []) {
  const known = new Map(users.map((u) => [u.email, u]));

  await page.route(`${E2E.supabaseUrl}/auth/v1/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace("/auth/v1", "");
    const body = req.postDataJSON?.() ?? {};

    if (path === "/token" && url.searchParams.get("grant_type") === "password") {
      const user = known.get(body.email);
      if (!user || user.password !== body.password) {
        return json(route, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      return json(route, 200, await session(user));
    }
    if (path === "/signup") {
      const id = await withDb(async (sql) => {
        const [row] = await sql<{ id: string }[]>`
          insert into auth.users (email, raw_user_meta_data)
          values (${body.email}, ${JSON.stringify(body.data ?? {})}::text::jsonb)
          returning id`;
        return row!.id;
      });
      // Email confirmation enabled: GoTrue returns the user without a session.
      return json(route, 200, gotrueUser({ id, email: body.email, fullName: body.data?.full_name, confirmed: false }));
    }
    if (path === "/recover") return json(route, 200, {});
    if (path === "/logout") return route.fulfill({ status: 204 });
    if (path === "/user") {
      // Resolve the caller from the bearer token, as GoTrue does.
      const token = (await req.headerValue("authorization"))?.replace(/^Bearer /i, "") ?? "";
      const sub = JSON.parse(Buffer.from(token.split(".")[1] ?? "e30", "base64url").toString()).sub;
      const user = [...known.values()].find((u) => u.id === sub);
      if (!user) return json(route, 401, { msg: "invalid token" });
      if (body.data?.full_name) user.fullName = body.data.full_name;
      if (body.password) user.password = body.password;
      return json(route, 200, gotrueUser(user));
    }
    return json(route, 404, { msg: `E2E mock: unhandled ${req.method()} ${path}` });
  });
}

/** Signs in through the real login form. */
export async function signIn(page: Page, user: E2EUser) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export const test = base;
export { expect };
