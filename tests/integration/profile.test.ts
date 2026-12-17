import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, type TestContext, type TestUser } from "../support/harness";

let t: TestContext;
let user: TestUser;
beforeAll(async () => {
  t = await createTestContext();
  user = await t.createUser({ fullName: "Pat" });
});
afterAll(() => t.close());

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

const upload = (bytes: Uint8Array<ArrayBuffer>, type: string, token = user.token) => {
  const form = new FormData();
  form.append("file", new File([bytes], "avatar", { type }));
  return t.request("/api/v1/profile/avatar", { method: "POST", token, body: form });
};

describe("profile", () => {
  it("returns the caller's profile (created by the auth trigger)", async () => {
    const res = await t.request("/api/v1/profile", { token: user.token });
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({ id: user.id, email: user.email, fullName: "Pat", role: "user" });
  });

  it("updates allowed fields and ignores privileged ones", async () => {
    const res = await t.request("/api/v1/profile", {
      method: "PATCH",
      token: user.token,
      json: { fullName: "Pat Smith", role: "admin", email: "other@example.test" },
    });
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({ fullName: "Pat Smith", role: "user", email: user.email });
  });

  it("uploads, replaces and removes an avatar", async () => {
    const first = await upload(PNG, "image/png");
    expect(first.status).toBe(200);
    const url1 = (await first.json()).data.avatarUrl as string;
    expect(url1).toMatch(new RegExp(`/${user.id}/.+\\.png$`));
    expect(t.storage.objects.size).toBe(1);

    const second = await upload(PNG, "image/png");
    const url2 = (await second.json()).data.avatarUrl as string;
    expect(url2).not.toBe(url1);
    expect(t.storage.objects.size).toBe(1); // old object cleaned up

    const removed = await t.request("/api/v1/profile/avatar", { method: "DELETE", token: user.token });
    expect((await removed.json()).data.avatarUrl).toBeNull();
    expect(t.storage.objects.size).toBe(0);
  });

  it("rejects files that are not images, whatever their declared type", async () => {
    const res = await upload(new TextEncoder().encode("<script>alert(1)</script>"), "image/png");
    expect(res.status).toBe(400);
  });

  it("rejects oversized uploads", async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(PNG);
    const res = await upload(big, "image/png");
    expect(res.status).toBe(413);
  });
});
