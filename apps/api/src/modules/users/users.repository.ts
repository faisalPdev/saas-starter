import type { ListUsersParams, Role } from "@saas/shared";
import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { authUsers } from "drizzle-orm/supabase";
import { likePattern, toLimitOffset } from "../../core/http/pagination";
import type { Executor } from "../../infrastructure/database/client";
import { profiles, projects } from "../../infrastructure/database/schema";

/*
 * Admin-only data access. Runs on the privileged connection (no RLS) and must
 * only be reached through routes guarded by requireRole("admin").
 */

type ListOptions = ListUsersParams;

const sortColumns = {
  createdAt: profiles.createdAt,
  email: profiles.email,
  fullName: profiles.fullName,
} as const;

// Join profiles with auth.users and aggregate project counts in one query.
const adminUserSelection = {
  id: profiles.id,
  email: profiles.email,
  fullName: profiles.fullName,
  avatarUrl: profiles.avatarUrl,
  role: profiles.role,
  createdAt: profiles.createdAt,
  updatedAt: profiles.updatedAt,
  emailConfirmedAt: authUsers.emailConfirmedAt,
  lastSignInAt: authUsers.lastSignInAt,
  projectCount: count(projects.id),
};

const adminUserQuery = (db: Executor) =>
  db
    .select(adminUserSelection)
    .from(profiles)
    .leftJoin(authUsers, eq(authUsers.id, profiles.id))
    .leftJoin(projects, eq(projects.ownerId, profiles.id))
    .groupBy(profiles.id, authUsers.id)
    .$dynamic();

export async function listUsers(db: Executor, q: ListOptions) {
  const filters: SQL[] = [];
  if (q.role) filters.push(eq(profiles.role, q.role));
  if (q.search) {
    const pattern = likePattern(q.search);
    const match = or(ilike(profiles.email, pattern), ilike(profiles.fullName, pattern));
    if (match) filters.push(match);
  }
  const where = filters.length ? and(...filters) : undefined;
  const { limit, offset } = toLimitOffset(q.page, q.pageSize);
  const direction = q.order === "asc" ? asc : desc;

  const rows = await adminUserQuery(db)
    .where(where)
    .orderBy(direction(sortColumns[q.sort]), asc(profiles.id))
    .limit(limit)
    .offset(offset);
  const [totals] = await db.select({ total: count() }).from(profiles).where(where);
  return { rows, total: totals?.total ?? 0 };
}

export async function findUser(db: Executor, id: string) {
  const [row] = await adminUserQuery(db).where(eq(profiles.id, id)).limit(1);
  return row;
}

export async function updateUser(db: Executor, id: string, values: { fullName?: string | null; role?: Role }) {
  const [row] = await db.update(profiles).set(values).where(eq(profiles.id, id)).returning({ id: profiles.id });
  return row;
}

export async function countAdmins(db: Executor) {
  const [row] = await db.select({ total: count() }).from(profiles).where(eq(profiles.role, "admin"));
  return row?.total ?? 0;
}
