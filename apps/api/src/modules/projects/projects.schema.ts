import {
  createProjectSchema,
  dataEnvelope,
  listEnvelope,
  listProjectsQuerySchema,
  projectSchema,
  projectStatsSchema,
  updateProjectSchema,
} from "@saas/shared";

// Named OpenAPI components; the schemas themselves live in @saas/shared.
export const Project = projectSchema.openapi("Project");
export const ProjectResponse = dataEnvelope(Project);
export const ProjectListResponse = listEnvelope(Project);
export const ProjectStatsResponse = dataEnvelope(projectStatsSchema.openapi("ProjectStats"));
export const CreateProject = createProjectSchema.openapi("CreateProject");
export const UpdateProject = updateProjectSchema.openapi("UpdateProject");
export const ListProjectsQuery = listProjectsQuerySchema;
