import { createApiClient } from "@saas/api/client";
import type { ApiError } from "@saas/shared";
import type { ClientResponse } from "hono/client";
import { authClient } from "./auth-client";
import { env, envResult } from "./env";

/** Error thrown for any non-2xx API response, carrying the standard error envelope. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiError["error"]["code"] | "NETWORK_ERROR",
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }

  /** Field errors from a VALIDATION_ERROR response, keyed by field name. */
  get fieldErrors(): Record<string, string[]> {
    const d = this.details as { fieldErrors?: Record<string, string[]> } | undefined;
    return d?.fieldErrors ?? {};
  }
}

/** Attaches the current Supabase access token (refreshed automatically when needed). */
const authenticatedFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);
  const { data } = await authClient.getSession();
  if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
  try {
    return await fetch(input, { ...init, headers });
  } catch {
    throw new ApiRequestError(0, "NETWORK_ERROR", "Could not reach the server. Check your connection.");
  }
};

/** Type-safe client generated from the API's route definitions (Hono RPC). */
export const api = envResult.ok
  ? createApiClient(env.apiUrl, { fetch: authenticatedFetch })
  : (undefined as unknown as ReturnType<typeof createApiClient>);

type SuccessStatus = 200 | 201 | 202 | 204;
type SuccessBody<R> =
  R extends ClientResponse<infer Body, infer Status, infer _Format>
    ? Status extends SuccessStatus
      ? Body
      : never
    : never;

/**
 * Awaits an RPC call and returns its typed success body, or throws ApiRequestError.
 * `await unwrap(api.api.v1.projects.$get({ query }))`
 */
export async function unwrap<R extends ClientResponse<unknown, number, string>>(
  call: Promise<R>,
): Promise<SuccessBody<R>> {
  const res = await call;
  if (res.ok) {
    if (res.status === 204) return undefined as SuccessBody<R>;
    return (await res.json()) as SuccessBody<R>;
  }
  let body: Partial<ApiError> | undefined;
  try {
    body = (await res.json()) as ApiError;
  } catch {
    body = undefined;
  }
  throw new ApiRequestError(
    res.status,
    body?.error?.code ?? "INTERNAL_ERROR",
    body?.error?.message ?? `Request failed (${res.status})`,
    body?.error?.details,
    body?.error?.requestId ?? res.headers.get("X-Request-Id") ?? undefined,
  );
}
