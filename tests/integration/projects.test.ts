import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext, type TestUser } from "../support/harness";

let t: TestContext;
let alice: TestUser;
let bob: TestUser;

beforeAll(async () => {
  t = await createTestContext();
  alice = await t.createUser({ fullName: "Alice" });
  bob = await t.createUser({ fullName: "Bob" });
});
afterAll(() => t.close());

const create = (user: TestUser, json: unknown) =>
  t.request("/api/v1/projects", { method: "POST", token: user.token, json });

describe("projects CRUD", () => {
  it("requires authentication", async () => {
    expect((await t.request("/api/v1/projects")).status).toBe(401);
  });

  it("creates, reads, updates and deletes a project", async () => {
    const created = await create(alice, { name: "  Launch plan ", description: "Q1" });
    expect(created.status).toBe(201);
    const { data: project } = await created.json();
    expect(project).toMatchObject({ name: "Launch plan", description: "Q1", status: "active", ownerId: alice.id });

    const fetched = await t.request(`/api/v1/projects/${project.id}`, { token: alice.token });
    expect((await fetched.json()).data.id).toBe(project.id);

    const updated = await t.request(`/api/v1/projects/${project.id}`, {
      method: "PATCH",
      token: alice.token,
      json: { status: "paused" },
    });
    expect(updated.status).toBe(200);
    const { data: after } = await updated.json();
    expect(after.status).toBe("paused");
    expect(new Date(after.updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(project.updatedAt).getTime());

    const deleted = await t.request(`/api/v1/projects/${project.id}`, { method: "DELETE", token: alice.token });
    expect(deleted.status).toBe(204);
    expect((await t.request(`/api/v1/projects/${project.id}`, { token: alice.token })).status).toBe(404);
  });

  it("validates input", async () => {
    const empty = await create(alice, { name: "" });
    expect(empty.status).toBe(400);
    const body = await empty.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.fieldErrors.name).toBeTruthy();

    expect((await create(alice, { name: "x".repeat(121) })).status).toBe(400);
    expect((await create(alice, { name: "ok", status: "deleted" })).status).toBe(400);
    expect((await t.request("/api/v1/projects/not-a-uuid", { token: alice.token })).status).toBe(400);
    const noFields = await t.request(`/api/v1/projects/${crypto.randomUUID()}`, {
      method: "PATCH",
      token: alice.token,
      json: {},
    });
    expect(noFields.status).toBe(400);
    const badJson = await t.request("/api/v1/projects", {
      method: "POST",
      token: alice.token,
      headers: { "Content-Type": "application/json" },
      body: "{not json",
    });
    expect(badJson.status).toBe(400);
  });

  it("ignores attempts to set the owner", async () => {
    const res = await create(alice, { name: "Mine", ownerId: bob.id });
    expect((await res.json()).data.ownerId).toBe(alice.id);
  });
});

describe("data isolation", () => {
  it("never exposes or modifies another user's projects", async () => {
    const { data: secret } = await (await create(alice, { name: "Alice secret" })).json();

    expect((await t.request(`/api/v1/projects/${secret.id}`, { token: bob.token })).status).toBe(404);
    const patch = await t.request(`/api/v1/projects/${secret.id}`, {
      method: "PATCH",
      token: bob.token,
      json: { name: "pwned" },
    });
    expect(patch.status).toBe(404);
    expect((await t.request(`/api/v1/projects/${secret.id}`, { method: "DELETE", token: bob.token })).status).toBe(404);

    const list = await (await t.request("/api/v1/projects?pageSize=100", { token: bob.token })).json();
    expect(list.data.map((p: { id: string }) => p.id)).not.toContain(secret.id);

    const stillThere = await (await t.request(`/api/v1/projects/${secret.id}`, { token: alice.token })).json();
    expect(stillThere.data.name).toBe("Alice secret");
  });
});

describe("listing", () => {
  let carol: TestUser;
  beforeAll(async () => {
    carol = await t.createUser();
    const names = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "100%_literal"];
    for (const [i, name] of names.entries()) {
      await create(carol, { name, status: i % 3 === 0 ? "archived" : "active" });
    }
  });

  it("paginates with metadata", async () => {
    const res = await t.request("/api/v1/projects?page=2&pageSize=4&sort=name&order=asc", { token: carol.token });
    const body = await res.json();
    expect(body.meta).toEqual({ page: 2, pageSize: 4, total: 6, totalPages: 2 });
    expect(body.data.map((p: { name: string }) => p.name)).toEqual(["Epsilon", "Gamma"]);
  });

  it("searches case-insensitively and treats wildcards literally", async () => {
    const ph = await (await t.request("/api/v1/projects?search=ALP", { token: carol.token })).json();
    expect(ph.data.map((p: { name: string }) => p.name)).toEqual(["Alpha"]);
    const pct = await (await t.request("/api/v1/projects?search=%25_", { token: carol.token })).json();
    expect(pct.data.map((p: { name: string }) => p.name)).toEqual(["100%_literal"]);
  });

  it("filters by status", async () => {
    const res = await (await t.request("/api/v1/projects?status=archived", { token: carol.token })).json();
    expect(res.meta.total).toBe(2);
    expect(res.data.every((p: { status: string }) => p.status === "archived")).toBe(true);
  });

  it("rejects out-of-range pagination", async () => {
    expect((await t.request("/api/v1/projects?pageSize=1000", { token: carol.token })).status).toBe(400);
    expect((await t.request("/api/v1/projects?page=0", { token: carol.token })).status).toBe(400);
  });

  it("aggregates stats and invalidates the cache on writes", async () => {
    const stats = await (await t.request("/api/v1/projects/stats", { token: carol.token })).json();
    expect(stats.data).toMatchObject({ total: 6, byStatus: { active: 4, paused: 0, archived: 2 } });
    expect(stats.data.recent).toHaveLength(5);
    expect(t.cache.store.has(`project-stats:${carol.id}`)).toBe(true);

    await create(carol, { name: "Zeta", status: "paused" });
    expect(t.cache.store.has(`project-stats:${carol.id}`)).toBe(false);
    const fresh = await (await t.request("/api/v1/projects/stats", { token: carol.token })).json();
    expect(fresh.data.byStatus.paused).toBe(1);
  });
});
