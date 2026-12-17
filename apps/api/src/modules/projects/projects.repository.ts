import type { ListProjectsParams, ProjectStatus } from "@saas/shared";
import { and, asc, count, desc, eq, ilike, type SQL } from "drizzle-orm";
import { likePattern, toLimitOffset } from "../../core/http/pagination";
import type { Executor } from "../../infrastructure/database/client";
import { type NewProjectRow, projects } from "../../infrastructure/database/schema";

type ListOptions = ListProjectsParams;

const sortColumns = {
  createdAt: projects.createdAt,
  updatedAt: projects.updatedAt,
  name: projects.name,
} as const;

/*
 * Every query filters by owner explicitly even though RLS enforces it too:
 * it lets Postgres use the (owner_id, ...) indexes and keeps intent obvious.
 */
const ownedBy = (ownerId: string, id?: string) =>
  id ? and(eq(projects.ownerId, ownerId), eq(projects.id, id)) : eq(projects.ownerId, ownerId);

export async function listProjects(db: Executor, ownerId: string, q: ListOptions) {
  const filters: SQL[] = [eq(projects.ownerId, ownerId)];
  if (q.status) filters.push(eq(projects.status, q.status));
  if (q.search) filters.push(ilike(projects.name, likePattern(q.search)));
  const where = and(...filters);
  const { limit, offset } = toLimitOffset(q.page, q.pageSize);
  const direction = q.order === "asc" ? asc : desc;

  const rows = await db
    .select()
    .from(projects)
    .where(where)
    .orderBy(direction(sortColumns[q.sort]), desc(projects.id))
    .limit(limit)
    .offset(offset);
  const [totals] = await db.select({ total: count() }).from(projects).where(where);
  return { rows, total: totals?.total ?? 0 };
}

export async function findProject(db: Executor, ownerId: string, id: string) {
  const [row] = await db.select().from(projects).where(ownedBy(ownerId, id)).limit(1);
  return row;
}

export async function insertProject(db: Executor, values: NewProjectRow) {
  const [row] = await db.insert(projects).values(values).returning();
  return row;
}

export async function updateProject(
  db: Executor,
  ownerId: string,
  id: string,
  values: Partial<Pick<NewProjectRow, "name" | "description" | "status">>,
) {
  const [row] = await db.update(projects).set(values).where(ownedBy(ownerId, id)).returning();
  return row;
}

export async function deleteProject(db: Executor, ownerId: string, id: string) {
  const [row] = await db.delete(projects).where(ownedBy(ownerId, id)).returning({ id: projects.id });
  return row;
}

/** Aggregation: project counts grouped by status. */
export async function countByStatus(db: Executor, ownerId: string) {
  return db
    .select({ status: projects.status, total: count() })
    .from(projects)
    .where(eq(projects.ownerId, ownerId))
    .groupBy(projects.status) as Promise<{ status: ProjectStatus; total: number }[]>;
}

export async function recentProjects(db: Executor, ownerId: string, limit = 5) {
  return db.select().from(projects).where(eq(projects.ownerId, ownerId)).orderBy(desc(projects.updatedAt)).limit(limit);
}
