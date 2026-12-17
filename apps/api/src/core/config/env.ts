import { z } from "zod";
import type { Bindings } from "../types/env";

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? v.trim() : undefined));

const configSchema = z
  .object({
    ENVIRONMENT: z.enum(["development", "test", "staging", "production"]),
    APP_URL: z.url(),
    SUPABASE_URL: z.url(),
    SUPABASE_SECRET_KEY: z.string().min(1, "SUPABASE_SECRET_KEY is required"),
    SUPABASE_JWT_SECRET: optionalString,
    DATABASE_URL: optionalString,
    ALLOWED_ORIGINS: optionalString,
    WEBHOOK_SECRET: optionalString,
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
    R2_PUBLIC_URL: optionalString,
    hasHyperdrive: z.boolean(),
  })
  .refine((c) => c.hasHyperdrive || c.DATABASE_URL, {
    message: "Configure a HYPERDRIVE binding or the DATABASE_URL secret",
    path: ["DATABASE_URL"],
  });

export type AppConfig = {
  environment: z.infer<typeof configSchema>["ENVIRONMENT"];
  appUrl: string;
  supabaseUrl: string;
  supabaseSecretKey: string;
  jwtSecret: string | undefined;
  databaseUrl: string | undefined;
  allowedOrigins: string[];
  webhookSecret: string | undefined;
  logLevel: "debug" | "info" | "warn" | "error";
  r2PublicUrl: string | undefined;
  isProduction: boolean;
};

export class ConfigError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid configuration:\n  - ${issues.join("\n  - ")}`);
    this.name = "ConfigError";
  }
}

// Bindings are stable for the lifetime of an isolate, so validate once per env object.
const cache = new WeakMap<object, AppConfig>();

export function loadConfig(env: Bindings): AppConfig {
  const cached = cache.get(env);
  if (cached) return cached;

  const parsed = configSchema.safeParse({ ...env, hasHyperdrive: Boolean(env.HYPERDRIVE) });
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
  }
  const c = parsed.data;
  const config: AppConfig = {
    environment: c.ENVIRONMENT,
    appUrl: c.APP_URL.replace(/\/$/, ""),
    supabaseUrl: c.SUPABASE_URL.replace(/\/$/, ""),
    supabaseSecretKey: c.SUPABASE_SECRET_KEY,
    jwtSecret: c.SUPABASE_JWT_SECRET,
    databaseUrl: c.DATABASE_URL,
    allowedOrigins: (c.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    webhookSecret: c.WEBHOOK_SECRET,
    logLevel: c.LOG_LEVEL,
    r2PublicUrl: c.R2_PUBLIC_URL?.replace(/\/$/, ""),
    isProduction: c.ENVIRONMENT === "production",
  };
  cache.set(env, config);
  return config;
}
