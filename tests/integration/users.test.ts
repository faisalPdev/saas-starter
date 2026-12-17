import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext, type TestUser } from "../support/harness";

let t: TestContext;
let admin: TestUser;
let member: TestUser;

beforeAll(async () => {
  t = await createTestContext();
  admin = await t.createUser({ role: "admin", fullName: "Ada Admin" });
  member = await t.createUser({ fullName: "Mia Member" });
  await t.request("/api/v1/projects", { method: "POST", token: member.token, json: { name: "P1" } });
  await t.request("/api/v1/projects", { method: "POST", token: member.token, json: { name: "P2" } });
});
afterAll(() => t.close());

describe("admin user management", () => {
  it("is forbidden for regular users on every endpoint", async () => {
    const id = admin.id;
    const calls = [
      t.request("/api/v1/users", { token: member.token }),
      t.request(`/api/v1/users/${id}`, { token: member.token }),
      t.request("/api/v1/users", {
        method: "POST",
        token: member.token,
        json: { email: "x@y.z", password: "abc12345" },
      }),
      t.request(`/api/v1/users/${id}`, { method: "PATCH", token: member.token, json: { role: "user" } }),
      t.request(`/api/v1/users/${id}`, { method: "DELETE", token: member.token }),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(403);
  });

  it("lists users joined with auth data and project counts", async () => {
    const res = await t.request("/api/v1/users?search=mia", { token: admin.token });
    const body = await res.json();
    expect(body.meta.total).toBe(1);
    expect(body.data[0]).toMatchObject({ id: member.id, fullName: "Mia Member", role: "user", projectCount: 2 });
    expect(body.data[0].emailConfirmedAt).toBeTruthy();
  });

  it("filters by role", async () => {
    const body = await (await t.request("/api/v1/users?role=admin", { token: admin.token })).json();
    expect(body.data.map((u: { id: string }) => u.id)).toEqual([admin.id]);
  });

  it("creates users, applying the requested role", async () => {
    const res = await t.request("/api/v1/users", {
      method: "POST",
      token: admin.token,
      json: { email: "New.Admin@Example.test", password: "secret123", fullName: "New Admin", role: "admin" },
    });
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toMatchObject({ email: "new.admin@example.test", fullName: "New Admin", role: "admin" });

    const dup = await t.request("/api/v1/users", {
      method: "POST",
      token: admin.token,
      json: { email: "new.admin@example.test", password: "secret123" },
    });
    expect(dup.status).toBe(409);
  });

  it("validates new user input", async () => {
    const res = await t.request("/api/v1/users", {
      method: "POST",
      token: admin.token,
      json: { email: "bad", password: "short" },
    });
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(Object.keys(error.details.fieldErrors)).toEqual(expect.arrayContaining(["email", "password"]));
  });

  it("promotes and demotes users", async () => {
    const promote = await t.request(`/api/v1/users/${member.id}`, {
      method: "PATCH",
      token: admin.token,
      json: { role: "admin" },
    });
    expect((await promote.json()).data.role).toBe("admin");
    const demote = await t.request(`/api/v1/users/${member.id}`, {
      method: "PATCH",
      token: admin.token,
      json: { role: "user" },
    });
    expect((await demote.json()).data.role).toBe("user");
  });

  it("prevents admins from demoting or deleting themselves", async () => {
    const demote = await t.request(`/api/v1/users/${admin.id}`, {
      method: "PATCH",
      token: admin.token,
      json: { role: "user" },
    });
    expect(demote.status).toBe(400);
    const del = await t.request(`/api/v1/users/${admin.id}`, { method: "DELETE", token: admin.token });
    expect(del.status).toBe(400);
  });

  it("returns 404 for unknown users", async () => {
    const id = crypto.randomUUID();
    expect((await t.request(`/api/v1/users/${id}`, { token: admin.token })).status).toBe(404);
    expect((await t.request(`/api/v1/users/${id}`, { method: "DELETE", token: admin.token })).status).toBe(404);
  });

  it("deletes a user and cascades their data", async () => {
    const victim = await t.createUser();
    await t.request("/api/v1/projects", { method: "POST", token: victim.token, json: { name: "Doomed" } });
    const res = await t.request(`/api/v1/users/${victim.id}`, { method: "DELETE", token: admin.token });
    expect(res.status).toBe(204);
    const { rows } = await t.pg.query("select count(*)::int as n from public.projects where owner_id = $1", [
      victim.id,
    ]);
    expect(rows[0]).toEqual({ n: 0 });
    expect((await t.request("/api/v1/auth/me", { token: victim.token })).status).toBe(401);
  });
});
