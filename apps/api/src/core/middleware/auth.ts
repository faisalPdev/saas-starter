import type { Role } from "@saas/shared";
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { profiles } from "../../infrastructure/database/schema";
import { AppError } from "../errors/app-error";
import { createJwtVerifier, InvalidTokenError, type JwtVerifier } from "../security/jwt";
import type { AppEnv } from "../types/env";

let verifier: { key: string; verify: JwtVerifier } | undefined;
let verifierOverride: JwtVerifier | undefined;

/** Test hook: replace token verification (e.g. with a local JWKS). */
export function setJwtVerifier(v: JwtVerifier | undefined) {
  verifierOverride = v;
}

function getVerifier(supabaseUrl: string, jwtSecret: string | undefined): JwtVerifier {
  if (verifierOverride) return verifierOverride;
  const key = `${supabaseUrl}|${jwtSecret ?? ""}`;
  if (verifier?.key !== key) verifier = { key, verify: createJwtVerifier({ supabaseUrl, jwtSecret }) };
  return verifier.verify;
}

/**
 * Requires a valid Supabase access token (`Authorization: Bearer <jwt>`).
 *
 * The role is read from `public.profiles` (database-backed), never from the
 * token's user_metadata, which users can modify themselves.
 */
export const authenticate = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header("Authorization");
  const match = header?.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) throw AppError.unauthorized();

  const { supabaseUrl, jwtSecret } = c.get("config");
  let claims: Awaited<ReturnType<JwtVerifier>>;
  try {
    claims = await getVerifier(supabaseUrl, jwtSecret)(match[1]);
  } catch (err) {
    if (err instanceof InvalidTokenError) throw AppError.unauthorized(err.message);
    throw err;
  }

  const [profile] = await c
    .get("db")
    .select({ role: profiles.role, email: profiles.email })
    .from(profiles)
    .where(eq(profiles.id, claims.sub))
    .limit(1);
  if (!profile) throw AppError.unauthorized("User account no longer exists");

  c.set("auth", { userId: claims.sub, email: profile.email, role: profile.role, claims });
  await next();
});

/** Must run after `authenticate`. */
export const requireRole = (...roles: Role[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const auth = c.get("auth");
    if (!auth) throw AppError.unauthorized();
    if (!roles.includes(auth.role)) throw AppError.forbidden();
    await next();
  });
