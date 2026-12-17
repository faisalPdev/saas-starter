import { describe, expect, it } from "vitest";
import type { Bindings } from "../types/env";
import { ConfigError, loadConfig } from "./env";

const base: Bindings = {
  ENVIRONMENT: "production",
  APP_URL: "https://app.example.com/",
  SUPABASE_URL: "https://abc.supabase.co/",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  DATABASE_URL: "postgres://localhost/db",
};

describe("loadConfig", () => {
  it("normalises values", () => {
    const config = loadConfig({
      ...base,
      ALLOWED_ORIGINS: " https://a.com, https://b.com ,",
      SUPABASE_JWT_SECRET: " ",
    });
    expect(config).toMatchObject({
      appUrl: "https://app.example.com",
      supabaseUrl: "https://abc.supabase.co",
      allowedOrigins: ["https://a.com", "https://b.com"],
      jwtSecret: undefined,
      isProduction: true,
      logLevel: "info",
    });
  });

  it("lists every problem at once", () => {
    try {
      loadConfig({ ...base, SUPABASE_URL: "nope", SUPABASE_SECRET_KEY: "", ENVIRONMENT: "prod" });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as ConfigError).issues.join()).toMatch(/SUPABASE_URL.*SUPABASE_SECRET_KEY|ENVIRONMENT/);
      expect((err as ConfigError).issues.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("requires a database connection (Hyperdrive or DATABASE_URL)", () => {
    expect(() => loadConfig({ ...base, DATABASE_URL: undefined })).toThrow(/HYPERDRIVE|DATABASE_URL/);
    expect(() => loadConfig({ ...base, DATABASE_URL: undefined, HYPERDRIVE: {} as never })).not.toThrow();
  });
});
