import { createRoute } from "@hono/zod-openapi";
import { uuidParamSchema } from "@saas/shared";
import { bearerAuth, createRouter, errorResponses, jsonBody, jsonContent } from "../../core/http/openapi";
import { authenticate, requireRole } from "../../core/middleware/auth";
import { AdminUserListResponse, AdminUserResponse, CreateUser, ListUsersQuery, UpdateUser } from "./users.schema";
import * as service from "./users.service";

const tags = ["Users (admin)"];
const security = bearerAuth;
const denied = { 401: errorResponses[401], 403: errorResponses[403] };

const listRoute = createRoute({
  method: "get",
  path: "/",
  tags,
  security,
  summary: "List users",
  request: { query: ListUsersQuery },
  responses: { 200: jsonContent(AdminUserListResponse, "Page of users"), 400: errorResponses[400], ...denied },
});

const getRoute = createRoute({
  method: "get",
  path: "/{id}",
  tags,
  security,
  summary: "Get a user",
  request: { params: uuidParamSchema },
  responses: { 200: jsonContent(AdminUserResponse, "User"), 404: errorResponses[404], ...denied },
});

const createUserRoute = createRoute({
  method: "post",
  path: "/",
  tags,
  security,
  summary: "Create a user (email pre-confirmed)",
  request: { body: jsonBody(CreateUser) },
  responses: {
    201: jsonContent(AdminUserResponse, "Created"),
    400: errorResponses[400],
    409: errorResponses[409],
    ...denied,
  },
});

const updateRoute = createRoute({
  method: "patch",
  path: "/{id}",
  tags,
  security,
  summary: "Update a user's name or role",
  request: { params: uuidParamSchema, body: jsonBody(UpdateUser) },
  responses: {
    200: jsonContent(AdminUserResponse, "Updated"),
    400: errorResponses[400],
    404: errorResponses[404],
    ...denied,
  },
});

const deleteRoute = createRoute({
  method: "delete",
  path: "/{id}",
  tags,
  security,
  summary: "Delete a user and their data",
  request: { params: uuidParamSchema },
  responses: { 204: { description: "Deleted" }, 400: errorResponses[400], 404: errorResponses[404], ...denied },
});

const router = createRouter();
router.use(authenticate, requireRole("admin"));

export const usersRoutes = router
  .openapi(listRoute, async (c) => c.json(await service.list(c.var, c.req.valid("query")), 200))
  .openapi(getRoute, async (c) => c.json({ data: await service.get(c.var, c.req.valid("param").id) }, 200))
  .openapi(createUserRoute, async (c) => c.json({ data: await service.create(c.var, c.req.valid("json")) }, 201))
  .openapi(updateRoute, async (c) =>
    c.json({ data: await service.update(c.var, c.req.valid("param").id, c.req.valid("json")) }, 200),
  )
  .openapi(deleteRoute, async (c) => {
    await service.remove(c.var, c.req.valid("param").id);
    return c.body(null, 204);
  });
