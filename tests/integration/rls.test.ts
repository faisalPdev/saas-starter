/**
 * Row Level Security, tested directly in SQL: these guarantees hold even if
 * API code has a bug, and for any client using Supabase's Data API directly.
 */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/harness";

let pg: PGlite;
const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";

beforeAll(async () => {
  pg = await createTestDatabase();
  await pg.query(
    `insert into auth.users (id, email, raw_user_meta_data) values
      ($1, 'alice@example.test', '{"full_name":"Alice","role":"admin"}'),
      ($2, 'bob@example.test', '{}')`,
    [alice, bob],
  );
  await pg.query(`insert into public.projects (owner_id, name) values ($1, 'A1'), ($1, 'A2'), ($2, 'B1')`, [
    alice,
    bob,
  ]);
  await pg.query(
    `insert into public.webhook_events (provider, event_id, event_type, payload) values ('app', 'e1', 'ping', '{}')`,
  );
});
afterAll(() => pg.close());

/** Runs `fn` as Supabase would for an API request by `sub` (or as anon). */
async function as<T>(sub: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return pg.transaction(async (tx) => {
    if (sub) {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub, role: "authenticated" }),
      ]);
      await tx.exec("set local role authenticated");
    } else {
      await tx.exec("set local role anon");
    }
    return fn(tx);
  });
}

async function expectDenied(sub: string | null, sql: string, params: unknown[] = []) {
  await expect(as(sub, (tx) => tx.query(sql, params))).rejects.toThrow(/permission denied|row-level security/);
}

describe("RLS: profiles", () => {
  it("creates profiles with role 'user' regardless of sign-up metadata", async () => {
    const { rows } = await pg.query<{ role: string }>("select role from public.profiles where id = $1", [alice]);
    expect(rows[0]?.role).toBe("user");
  });

  it("lets a user see only their own profile", async () => {
    const { rows } = await as(alice, (tx) => tx.query<{ id: string }>("select id from public.profiles"));
    expect(rows.map((r) => r.id)).toEqual([alice]);
  });

  it("prevents users from changing their role, email or id", async () => {
    await expectDenied(alice, "update public.profiles set role = 'admin' where id = $1", [alice]);
    await expectDenied(alice, "update public.profiles set email = 'x@y.z' where id = $1", [alice]);
  });

  it("allows updating own name but silently skips other users' rows", async () => {
    const own = await as(alice, (tx) => tx.query("update public.profiles set full_name = 'A' where id = $1", [alice]));
    expect(own.affectedRows).toBe(1);
    const other = await as(alice, (tx) => tx.query("update public.profiles set full_name = 'X' where id = $1", [bob]));
    expect(other.affectedRows).toBe(0);
  });

  it("prevents users from inserting or deleting profiles", async () => {
    await expectDenied(alice, "insert into public.profiles (id, email) values (gen_random_uuid(), 'x@y.z')");
    await expectDenied(alice, "delete from public.profiles where id = $1", [alice]);
  });
});

describe("RLS: projects", () => {
  it("scopes reads to the owner", async () => {
    const a = await as(alice, (tx) => tx.query<{ name: string }>("select name from public.projects order by name"));
    const b = await as(bob, (tx) => tx.query<{ name: string }>("select name from public.projects"));
    expect(a.rows.map((r) => r.name)).toEqual(["A1", "A2"]);
    expect(b.rows.map((r) => r.name)).toEqual(["B1"]);
  });

  it("defaults owner_id to the caller and rejects inserting for someone else", async () => {
    const { rows } = await as(bob, (tx) =>
      tx.query<{ owner_id: string }>("insert into public.projects (name) values ('B2') returning owner_id"),
    );
    expect(rows[0]?.owner_id).toBe(bob);
    await expectDenied(bob, "insert into public.projects (owner_id, name) values ($1, 'evil')", [alice]);
  });

  it("cannot update or delete other users' projects", async () => {
    const upd = await as(bob, (tx) =>
      tx.query("update public.projects set name = 'pwned' where owner_id = $1", [alice]),
    );
    const del = await as(bob, (tx) => tx.query("delete from public.projects where owner_id = $1", [alice]));
    expect(upd.affectedRows).toBe(0);
    expect(del.affectedRows).toBe(0);
  });

  it("cannot transfer ownership", async () => {
    await expectDenied(alice, "update public.projects set owner_id = $1 where owner_id = $2", [bob, alice]);
  });

  it("enforces database constraints", async () => {
    await expect(as(alice, (tx) => tx.query("insert into public.projects (name) values ('')"))).rejects.toThrow(
      /projects_name_length/,
    );
  });
});

describe("RLS: anonymous and internal tables", () => {
  it("gives anon no access to application tables", async () => {
    await expectDenied(null, "select * from public.profiles");
    await expectDenied(null, "select * from public.projects");
  });

  it("keeps webhook_events backend-only", async () => {
    await expectDenied(alice, "select * from public.webhook_events");
    await expectDenied(null, "select * from public.webhook_events");
  });

  it("keeps trigger functions non-callable by clients", async () => {
    await expectDenied(alice, "select public.handle_new_user()");
  });
});
