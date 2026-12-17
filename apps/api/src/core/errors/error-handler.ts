import type { ApiError } from "@saas/shared";
import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError, z } from "zod";
import { ConfigError } from "../config/env";
import { reportError } from "../logging/error-reporter";
import type { AppEnv } from "../types/env";
import { AppError } from "./app-error";

/** Postgres error codes we translate into client errors. */
const PG_UNIQUE_VIOLATION = "23505";
const PG_FOREIGN_KEY_VIOLATION = "23503";
const PG_CHECK_VIOLATION = "23514";
const PG_INSUFFICIENT_PRIVILEGE = "42501";

function pgCode(err: unknown): string | undefined {
  // Drizzle wraps driver errors; the driver error is on `cause`.
  for (let e: unknown = err, depth = 0; e && depth < 3; depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

export function toAppError(err: unknown): AppError | undefined {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    return new AppError("VALIDATION_ERROR", "Invalid request", z.flattenError(err));
  }
  if (err instanceof HTTPException) {
    if (err.status === 413) return new AppError("PAYLOAD_TOO_LARGE", "Request body too large");
    if (err.status === 401) return AppError.unauthorized();
    if (err.status < 500) return new AppError("BAD_REQUEST", err.message || "Bad request");
    return undefined;
  }
  switch (pgCode(err)) {
    case PG_UNIQUE_VIOLATION:
      return AppError.conflict("A record with these values already exists");
    case PG_FOREIGN_KEY_VIOLATION:
      return AppError.badRequest("Referenced record does not exist");
    case PG_CHECK_VIOLATION:
      return new AppError("VALIDATION_ERROR", "Value violates a database constraint");
    case PG_INSUFFICIENT_PRIVILEGE:
      return AppError.forbidden();
    default:
      return undefined;
  }
}

export function errorBody(c: Context, code: ApiError["error"]["code"], message: string, details?: unknown): ApiError {
  return {
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
      requestId: c.get("requestId"),
    },
  };
}

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  const appError = toAppError(err);
  if (appError) {
    return c.json(errorBody(c, appError.code, appError.message, appError.details), appError.status);
  }
  if (err instanceof ConfigError) {
    console.error(JSON.stringify({ level: "error", msg: err.message }));
    return c.json(errorBody(c, "SERVICE_UNAVAILABLE", "Service is misconfigured"), 503);
  }
  reportError(c, err);
  return c.json(errorBody(c, "INTERNAL_ERROR", "Something went wrong"), 500);
};

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.json(errorBody(c, "NOT_FOUND", `Route ${c.req.method} ${c.req.path} not found`), 404);
