import {
  type CreateProjectInput,
  createProjectSchema,
  PROJECT_STATUSES,
  type Project,
  type ProjectStats,
  type UpdateProjectInput,
} from "@saas/shared";
import { AppError } from "../../core/errors/app-error";
import { paginationMeta } from "../../core/http/pagination";
import type { AuthContext } from "../../core/types/env";
import { type CacheAdapter, cached } from "../../infrastructure/cloudflare/cache";
import { type Database, withRls } from "../../infrastructure/database/client";
import type { ProjectRow } from "../../infrastructure/database/schema";
import * as repo from "./projects.repository";

interface Ctx {
  db: Database;
  auth: AuthContext;
  cache: CacheAdapter;
}

const STATS_TTL_SECONDS = 60;
const statsKey = (userId: string) => `project-stats:${userId}`;

export const toProject = (row: ProjectRow): Project => ({
  id: row.id,
  ownerId: row.ownerId,
  name: row.name,
  description: row.description,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

// Writes invalidate the cached dashboard stats (when KV caching is enabled).
const invalidateStats = (ctx: Ctx) => ctx.cache.delete(statsKey(ctx.auth.userId)).catch(() => {});

export async function list(ctx: Ctx, query: Parameters<typeof repo.listProjects>[2]) {
  const { rows, total } = await withRls(ctx.db, ctx.auth.claims, (tx) => repo.listProjects(tx, ctx.auth.userId, query));
  return { data: rows.map(toProject), meta: paginationMeta(query.page, query.pageSize, total) };
}

export async function get(ctx: Ctx, id: string): Promise<Project> {
  const row = await withRls(ctx.db, ctx.auth.claims, (tx) => repo.findProject(tx, ctx.auth.userId, id));
  if (!row) throw AppError.notFound("Project");
  return toProject(row);
}

export async function create(ctx: Ctx, input: CreateProjectInput): Promise<Project> {
  const values = createProjectSchema.parse(input);
  const row = await withRls(ctx.db, ctx.auth.claims, (tx) =>
    repo.insertProject(tx, { ...values, ownerId: ctx.auth.userId }),
  );
  if (!row) throw new Error("Insert returned no row");
  await invalidateStats(ctx);
  return toProject(row);
}

export async function update(ctx: Ctx, id: string, input: UpdateProjectInput): Promise<Project> {
  const row = await withRls(ctx.db, ctx.auth.claims, (tx) => repo.updateProject(tx, ctx.auth.userId, id, input));
  if (!row) throw AppError.notFound("Project");
  await invalidateStats(ctx);
  return toProject(row);
}

export async function remove(ctx: Ctx, id: string): Promise<void> {
  const row = await withRls(ctx.db, ctx.auth.claims, (tx) => repo.deleteProject(tx, ctx.auth.userId, id));
  if (!row) throw AppError.notFound("Project");
  await invalidateStats(ctx);
}

export function stats(ctx: Ctx): Promise<ProjectStats> {
  return cached(ctx.cache, statsKey(ctx.auth.userId), STATS_TTL_SECONDS, () =>
    withRls(ctx.db, ctx.auth.claims, async (tx) => {
      const grouped = await repo.countByStatus(tx, ctx.auth.userId);
      const recent = await repo.recentProjects(tx, ctx.auth.userId);
      const byStatus = Object.fromEntries(PROJECT_STATUSES.map((s) => [s, 0])) as ProjectStats["byStatus"];
      for (const g of grouped) byStatus[g.status] = Number(g.total);
      return {
        total: Object.values(byStatus).reduce((a, b) => a + b, 0),
        byStatus,
        recent: recent.map(toProject),
      };
    }),
  );
}
