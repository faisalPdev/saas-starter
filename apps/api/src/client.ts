import { hc } from "hono/client";
import type { AppType } from "./app";

/**
 * Type-safe Hono RPC client for the frontend: `import { createApiClient } from "@saas/api/client"`.
 * Only types cross the package boundary; at runtime `hc` is a small fetch wrapper.
 */
export type { AppType };
export const createApiClient = (...args: Parameters<typeof hc>) => hc<AppType>(...args);
export type ApiClient = ReturnType<typeof createApiClient>;
