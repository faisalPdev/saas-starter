import { type AdminUser, type CreateUserInput, createUserSchema, type UpdateUserInput } from "@saas/shared";
import { AppError } from "../../core/errors/app-error";
import { paginationMeta } from "../../core/http/pagination";
import type { AuthContext } from "../../core/types/env";
import type { Database } from "../../infrastructure/database/client";
import type { AuthAdmin } from "../../infrastructure/supabase/admin";
import * as repo from "./users.repository";

interface Ctx {
  db: Database;
  auth: AuthContext;
  authAdmin: AuthAdmin;
}

type Row = NonNullable<Awaited<ReturnType<typeof repo.findUser>>>;

const toAdminUser = (row: Row): AdminUser => ({
  id: row.id,
  email: row.email,
  fullName: row.fullName,
  avatarUrl: row.avatarUrl,
  role: row.role,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  emailConfirmedAt: row.emailConfirmedAt?.toISOString() ?? null,
  lastSignInAt: row.lastSignInAt?.toISOString() ?? null,
  projectCount: Number(row.projectCount),
});

export async function list(ctx: Pick<Ctx, "db">, query: Parameters<typeof repo.listUsers>[1]) {
  const { rows, total } = await repo.listUsers(ctx.db, query);
  return { data: rows.map(toAdminUser), meta: paginationMeta(query.page, query.pageSize, total) };
}

export async function get(ctx: Pick<Ctx, "db">, id: string): Promise<AdminUser> {
  const row = await repo.findUser(ctx.db, id);
  if (!row) throw AppError.notFound("User");
  return toAdminUser(row);
}

/**
 * Creates the auth user through the Supabase Admin API (a database trigger then
 * creates the profile with role "user"), and applies the requested role here.
 */
export async function create(ctx: Ctx, input: CreateUserInput): Promise<AdminUser> {
  const values = createUserSchema.parse(input);
  const { id } = await ctx.authAdmin.createUser({
    email: values.email,
    password: values.password,
    fullName: values.fullName,
  });
  if (values.role !== "user") await repo.updateUser(ctx.db, id, { role: values.role });
  return get(ctx, id);
}

export async function update(ctx: Ctx, id: string, input: UpdateUserInput): Promise<AdminUser> {
  if (input.role && input.role !== "admin" && id === ctx.auth.userId) {
    throw AppError.badRequest("You cannot remove your own admin role");
  }
  const updated = await ctx.db.transaction(async (tx) => {
    const row = await repo.updateUser(tx, id, input);
    // Guard against locking everyone out of administration.
    if (row && input.role && (await repo.countAdmins(tx)) === 0) {
      throw AppError.badRequest("At least one admin is required");
    }
    return row;
  });
  if (!updated) throw AppError.notFound("User");
  return get(ctx, id);
}

/** Deletes the auth user; the profile and owned data cascade in the database. */
export async function remove(ctx: Ctx, id: string): Promise<void> {
  if (id === ctx.auth.userId) throw AppError.badRequest("You cannot delete your own account here");
  await get(ctx, id); // 404 before calling the external API
  await ctx.authAdmin.deleteUser(id);
}
