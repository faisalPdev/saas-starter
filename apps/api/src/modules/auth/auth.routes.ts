import { createRoute } from "@hono/zod-openapi";
import { dataEnvelope } from "@saas/shared";
import { bearerAuth, createRouter, errorResponses, jsonContent } from "../../core/http/openapi";
import { authenticate } from "../../core/middleware/auth";
import { sessionSchema } from "./auth.schema";
import { getSession } from "./auth.service";

/**
 * Sign-up, sign-in, sign-out, email verification and password reset are handled
 * by Supabase Auth directly from the browser (supabase-js with the publishable key).
 * The API only verifies the resulting access tokens and resolves roles.
 */
const meRoute = createRoute({
  method: "get",
  path: "/me",
  tags: ["Auth"],
  summary: "Current session and role",
  security: bearerAuth,
  middleware: [authenticate] as const,
  responses: {
    200: jsonContent(dataEnvelope(sessionSchema), "Current session"),
    401: errorResponses[401],
  },
});

export const authRoutes = createRouter().openapi(meRoute, (c) => c.json({ data: getSession(c.get("auth")) }, 200));
