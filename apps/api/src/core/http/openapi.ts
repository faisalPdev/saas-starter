import { type Hook, OpenAPIHono } from "@hono/zod-openapi";
import { apiErrorSchema } from "@saas/shared";
import { z } from "zod";
import { errorBody } from "../errors/error-handler";
import type { AppEnv } from "../types/env";

/** Turns request validation failures into the standard 400 error envelope. */
// biome-ignore lint/suspicious/noExplicitAny: matches the library's Hook signature
export const validationHook: Hook<any, AppEnv, any, any> = (result, c) => {
  if (!result.success) {
    return c.json(errorBody(c, "VALIDATION_ERROR", "Invalid request", z.flattenError(result.error)), 400);
  }
};

/** Creates a feature router with the shared validation behaviour. */
export const createRouter = () => new OpenAPIHono<AppEnv>({ defaultHook: validationHook });

const errorContent = (description: string) => ({
  description,
  content: { "application/json": { schema: apiErrorSchema } },
});

/** Standard error responses for route docs (and RPC client types). */
export const errorResponses = {
  400: errorContent("Invalid request"),
  401: errorContent("Missing or invalid access token"),
  403: errorContent("Insufficient permissions"),
  404: errorContent("Not found"),
  409: errorContent("Conflict"),
  413: errorContent("Payload too large"),
} as const;

export const jsonContent = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

export const jsonBody = <T extends z.ZodType>(schema: T) => ({
  required: true,
  content: { "application/json": { schema } },
});

export const bearerAuth = [{ bearerAuth: [] }];
