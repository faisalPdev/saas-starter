import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext } from "../support/harness";

let t: TestContext;
beforeAll(async () => {
  t = await createTestContext();
});
afterAll(() => t.close());

const me = (token?: string) => t.request("/api/v1/auth/me", { token });

describe("authentication", () => {
  it("rejects requests without a token", async () => {
    const res = await me();
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHORIZED");
  });

  it("rejects malformed tokens", async () => {
    expect((await me("not-a-jwt")).status).toBe(401);
  });

  it("rejects tokens signed with the wrong secret", async () => {
    const user = await t.createUser();
    const forged = await t.signToken({ sub: user.id }, { secret: "x".repeat(40) });
    expect((await me(forged)).status).toBe(401);
  });

  it("rejects expired tokens", async () => {
    const user = await t.createUser();
    const expired = await t.signToken({ sub: user.id }, { expiresIn: "-1m" });
    const res = await me(expired);
    expect(res.status).toBe(401);
    expect((await res.json()).error.message).toMatch(/expired/i);
  });

  it("rejects tokens from another issuer or audience", async () => {
    const user = await t.createUser();
    const otherIssuer = await t.signToken({ sub: user.id }, { issuer: "https://evil.supabase.co/auth/v1" });
    const otherAudience = await t.signToken({ sub: user.id }, { audience: "something-else" });
    expect((await me(otherIssuer)).status).toBe(401);
    expect((await me(otherAudience)).status).toBe(401);
  });

  it("rejects anon/service tokens (role claim must be 'authenticated')", async () => {
    const user = await t.createUser();
    const anon = await t.signToken({ sub: user.id, role: "anon" });
    expect((await me(anon)).status).toBe(401);
  });

  it("rejects tokens for users that no longer exist", async () => {
    const user = await t.createUser();
    await t.pg.query("delete from auth.users where id = $1", [user.id]);
    expect((await me(user.token)).status).toBe(401);
  });

  it("returns the session with the database-backed role", async () => {
    const user = await t.createUser();
    const res = await me(user.token);
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toMatchObject({ userId: user.id, email: user.email, role: "user" });
    expect(new Date(data.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });
});

describe("authorization", () => {
  it("ignores privileged roles in user-editable metadata", async () => {
    // Users can set raw_user_meta_data themselves at sign-up; it must never grant admin.
    const sneaky = await t.createUser({ metadata: { role: "admin", is_admin: true } });
    const token = await t.signToken({ sub: sneaky.id, user_metadata: { role: "admin" }, app_role: "admin" });
    const session = await (await me(token)).json();
    expect(session.data.role).toBe("user");
    expect((await t.request("/api/v1/users", { token })).status).toBe(403);
  });

  it("grants admin endpoints only to admins", async () => {
    const user = await t.createUser();
    const admin = await t.createUser({ role: "admin" });
    const denied = await t.request("/api/v1/users", { token: user.token });
    expect(denied.status).toBe(403);
    expect((await denied.json()).error.code).toBe("FORBIDDEN");
    expect((await t.request("/api/v1/users", { token: admin.token })).status).toBe(200);
  });

  it("takes effect immediately when an admin is demoted (role is not cached in the token)", async () => {
    const admin = await t.createUser({ role: "admin" });
    expect((await t.request("/api/v1/users", { token: admin.token })).status).toBe(200);
    await t.pg.query("update public.profiles set role = 'user' where id = $1", [admin.id]);
    expect((await t.request("/api/v1/users", { token: admin.token })).status).toBe(403);
  });
});
