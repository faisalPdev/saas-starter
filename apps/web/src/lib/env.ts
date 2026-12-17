import { z } from "zod";

/**
 * Public, build-time configuration. Everything prefixed VITE_ is embedded in the
 * JavaScript bundle and visible to anyone, so only publishable values belong here.
 */
const looksSecret = (key: string) => {
  if (key.startsWith("sb_secret_")) return true;
  // Legacy keys are JWTs; reject the service_role one.
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role";
  } catch {
    return false;
  }
};

const schema = z.object({
  VITE_SUPABASE_URL: z.url("VITE_SUPABASE_URL must be a URL"),
  VITE_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1, "VITE_SUPABASE_PUBLISHABLE_KEY is required")
    .refine((k) => !looksSecret(k), "VITE_SUPABASE_PUBLISHABLE_KEY is a SECRET key. Use the publishable (anon) key."),
  // Empty = same origin (single-Worker deployment). Set it for split deployments.
  VITE_API_URL: z.union([z.url(), z.literal("")]).optional(),
  VITE_APP_NAME: z.string().default("SaaS Starter"),
});

export type PublicEnv = {
  supabaseUrl: string;
  supabasePublishableKey: string;
  apiUrl: string;
  appName: string;
};

function load(): { ok: true; env: PublicEnv } | { ok: false; issues: string[] } {
  const parsed = schema.safeParse(import.meta.env);
  if (!parsed.success) return { ok: false, issues: parsed.error.issues.map((i) => i.message) };
  const e = parsed.data;
  return {
    ok: true,
    env: {
      supabaseUrl: e.VITE_SUPABASE_URL.replace(/\/$/, ""),
      supabasePublishableKey: e.VITE_SUPABASE_PUBLISHABLE_KEY,
      apiUrl: (e.VITE_API_URL || window.location.origin).replace(/\/$/, ""),
      appName: e.VITE_APP_NAME,
    },
  };
}

export const envResult = load();

/** Throws if configuration is invalid; main.tsx renders a setup screen in that case. */
export const env: PublicEnv = envResult.ok
  ? envResult.env
  : new Proxy({} as PublicEnv, {
      get() {
        throw new Error("Invalid frontend configuration");
      },
    });
