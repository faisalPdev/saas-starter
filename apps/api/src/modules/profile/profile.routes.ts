import { createRoute } from "@hono/zod-openapi";
import { dataEnvelope, profileSchema, updateProfileSchema } from "@saas/shared";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { AppError } from "../../core/errors/app-error";
import { bearerAuth, createRouter, errorResponses, jsonBody, jsonContent } from "../../core/http/openapi";
import { authenticate } from "../../core/middleware/auth";
import type { AppEnv } from "../../core/types/env";
import * as service from "./profile.service";

const profileResponse = jsonContent(dataEnvelope(profileSchema.openapi("Profile")), "The caller's profile");

const getRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["Profile"],
  summary: "Get my profile",
  security: bearerAuth,
  responses: { 200: profileResponse, 401: errorResponses[401], 404: errorResponses[404] },
});

const updateRoute = createRoute({
  method: "patch",
  path: "/",
  tags: ["Profile"],
  summary: "Update my profile",
  security: bearerAuth,
  request: { body: jsonBody(updateProfileSchema) },
  responses: { 200: profileResponse, 400: errorResponses[400], 401: errorResponses[401] },
});

const uploadAvatarRoute = createRoute({
  method: "post",
  path: "/avatar",
  tags: ["Profile"],
  summary: "Upload my avatar (PNG, JPEG or WebP, max 2 MB)",
  security: bearerAuth,
  // 2 MB file + multipart overhead
  middleware: [bodyLimit({ maxSize: 2 * 1024 * 1024 + 64 * 1024 }) as MiddlewareHandler<AppEnv>] as const,
  request: {
    body: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: z.object({ file: z.instanceof(File).openapi({ type: "string", format: "binary" }) }),
        },
      },
    },
  },
  responses: {
    200: profileResponse,
    400: errorResponses[400],
    401: errorResponses[401],
    413: errorResponses[413],
  },
});

const deleteAvatarRoute = createRoute({
  method: "delete",
  path: "/avatar",
  tags: ["Profile"],
  summary: "Remove my avatar",
  security: bearerAuth,
  responses: { 200: profileResponse, 401: errorResponses[401] },
});

const router = createRouter();
router.use(authenticate);

export const profileRoutes = router
  .openapi(getRoute, async (c) => c.json({ data: await service.getProfile(c.var) }, 200))
  .openapi(updateRoute, async (c) => c.json({ data: await service.updateProfile(c.var, c.req.valid("json")) }, 200))
  .openapi(uploadAvatarRoute, async (c) => {
    const { file } = c.req.valid("form");
    if (!(file instanceof File)) throw AppError.badRequest("Expected a file in the 'file' field");
    return c.json({ data: await service.setAvatar(c.var, file) }, 200);
  })
  .openapi(deleteAvatarRoute, async (c) => c.json({ data: await service.removeAvatar(c.var) }, 200));
