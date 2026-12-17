import { z } from "zod";
import { paginationQuerySchema } from "./common";

export const PROJECT_STATUSES = ["active", "paused", "archived"] as const;
export const projectStatusSchema = z.enum(PROJECT_STATUSES);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const projectSchema = z.object({
  id: z.uuid(),
  ownerId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  status: projectStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Project = z.infer<typeof projectSchema>;

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  description: z.string().trim().max(2000).nullable().optional(),
  status: projectStatusSchema.default("active"),
});
export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    description: z.string().trim().max(2000).nullable(),
    status: projectStatusSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "Provide at least one field" });
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const PROJECT_SORT_FIELDS = ["createdAt", "updatedAt", "name"] as const;

export const listProjectsQuerySchema = paginationQuerySchema.extend({
  status: projectStatusSchema.optional(),
  sort: z.enum(PROJECT_SORT_FIELDS).default("createdAt"),
});
export type ListProjectsQuery = z.input<typeof listProjectsQuerySchema>;
export type ListProjectsParams = z.output<typeof listProjectsQuerySchema>;

export const projectStatsSchema = z.object({
  total: z.number().int(),
  byStatus: z.record(projectStatusSchema, z.number().int()),
  recent: z.array(projectSchema),
});
export type ProjectStats = z.infer<typeof projectStatsSchema>;
