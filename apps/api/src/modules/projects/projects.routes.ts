import { createRoute } from "@hono/zod-openapi";
import { uuidParamSchema } from "@saas/shared";
import { bearerAuth, createRouter, errorResponses, jsonBody, jsonContent } from "../../core/http/openapi";
import { authenticate } from "../../core/middleware/auth";
import {
  CreateProject,
  ListProjectsQuery,
  ProjectListResponse,
  ProjectResponse,
  ProjectStatsResponse,
  UpdateProject,
} from "./projects.schema";
import * as service from "./projects.service";

const tags = ["Projects"];
const security = bearerAuth;

const listRoute = createRoute({
  method: "get",
  path: "/",
  tags,
  security,
  summary: "List my projects (search, filter, sort, paginate)",
  request: { query: ListProjectsQuery },
  responses: {
    200: jsonContent(ProjectListResponse, "Page of projects"),
    400: errorResponses[400],
    401: errorResponses[401],
  },
});

const statsRoute = createRoute({
  method: "get",
  path: "/stats",
  tags,
  security,
  summary: "Project counts by status and recent activity",
  responses: { 200: jsonContent(ProjectStatsResponse, "Statistics"), 401: errorResponses[401] },
});

const getRoute = createRoute({
  method: "get",
  path: "/{id}",
  tags,
  security,
  summary: "Get a project",
  request: { params: uuidParamSchema },
  responses: {
    200: jsonContent(ProjectResponse, "Project"),
    400: errorResponses[400],
    401: errorResponses[401],
    404: errorResponses[404],
  },
});

const createProjectRoute = createRoute({
  method: "post",
  path: "/",
  tags,
  security,
  summary: "Create a project",
  request: { body: jsonBody(CreateProject) },
  responses: {
    201: jsonContent(ProjectResponse, "Created"),
    400: errorResponses[400],
    401: errorResponses[401],
  },
});

const updateRoute = createRoute({
  method: "patch",
  path: "/{id}",
  tags,
  security,
  summary: "Update a project",
  request: { params: uuidParamSchema, body: jsonBody(UpdateProject) },
  responses: {
    200: jsonContent(ProjectResponse, "Updated"),
    400: errorResponses[400],
    401: errorResponses[401],
    404: errorResponses[404],
  },
});

const deleteRoute = createRoute({
  method: "delete",
  path: "/{id}",
  tags,
  security,
  summary: "Delete a project",
  request: { params: uuidParamSchema },
  responses: {
    204: { description: "Deleted" },
    401: errorResponses[401],
    404: errorResponses[404],
  },
});

// `/stats` is registered before `/{id}` so it is not captured as an id.
const router = createRouter();
router.use(authenticate);

export const projectsRoutes = router
  .openapi(listRoute, async (c) => c.json(await service.list(c.var, c.req.valid("query")), 200))
  .openapi(statsRoute, async (c) => c.json({ data: await service.stats(c.var) }, 200))
  .openapi(getRoute, async (c) => c.json({ data: await service.get(c.var, c.req.valid("param").id) }, 200))
  .openapi(createProjectRoute, async (c) => c.json({ data: await service.create(c.var, c.req.valid("json")) }, 201))
  .openapi(updateRoute, async (c) =>
    c.json({ data: await service.update(c.var, c.req.valid("param").id, c.req.valid("json")) }, 200),
  )
  .openapi(deleteRoute, async (c) => {
    await service.remove(c.var, c.req.valid("param").id);
    return c.body(null, 204);
  });
