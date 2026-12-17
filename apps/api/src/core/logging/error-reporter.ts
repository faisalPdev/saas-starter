import type { Context } from "hono";
import type { AppEnv } from "../types/env";
import { createLogger, serializeError } from "./logger";

/**
 * Error tracking integration point. By default unexpected errors are logged as
 * structured JSON (visible in Workers Logs). To use Sentry or similar, call
 * `setErrorReporter` once at startup, e.g. in `src/index.ts`.
 */
export type ErrorReporter = (err: unknown, context: Record<string, unknown>) => void;

let reporter: ErrorReporter | undefined;

export function setErrorReporter(fn: ErrorReporter | undefined) {
  reporter = fn;
}

export function reportError(c: Context<AppEnv> | undefined, err: unknown, extra: Record<string, unknown> = {}) {
  const context = {
    requestId: c?.get("requestId"),
    method: c?.req.method,
    path: c?.req.path,
    userId: c?.get("auth")?.userId,
    ...extra,
  };
  const logger = c?.get("logger") ?? createLogger();
  logger.error("Unhandled error", { ...context, ...serializeError(err) });
  try {
    reporter?.(err, context);
  } catch {
    // Never let the reporter break the response.
  }
}
