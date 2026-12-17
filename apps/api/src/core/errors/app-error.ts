import type { ErrorCode } from "@saas/shared";
import type { ContentfulStatusCode } from "hono/utils/http-status";

const STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

/** An expected, client-facing error. Anything else is reported as INTERNAL_ERROR. */
export class AppError extends Error {
  readonly status: ContentfulStatusCode;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
    this.status = STATUS[code];
  }

  static badRequest = (message: string, details?: unknown) => new AppError("BAD_REQUEST", message, details);
  static unauthorized = (message = "Authentication required") => new AppError("UNAUTHORIZED", message);
  static forbidden = (message = "You do not have permission to perform this action") =>
    new AppError("FORBIDDEN", message);
  static notFound = (resource = "Resource") => new AppError("NOT_FOUND", `${resource} not found`);
  static conflict = (message: string) => new AppError("CONFLICT", message);
}
