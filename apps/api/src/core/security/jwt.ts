import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  errors,
  type JWTPayload,
  type JWTVerifyGetKey,
  jwtVerify,
} from "jose";

export interface VerifiedClaims extends JWTPayload {
  sub: string;
  email?: string;
  role?: string;
  session_id?: string;
  is_anonymous?: boolean;
}

export interface JwtVerifierOptions {
  supabaseUrl: string;
  /** Legacy shared secret (HS256). Only used for tokens whose header says HS256. */
  jwtSecret?: string;
  /** Override the key source (tests). Defaults to the project's JWKS endpoint. */
  jwks?: JWTVerifyGetKey;
}

export type JwtVerifier = (token: string) => Promise<VerifiedClaims>;

export class InvalidTokenError extends Error {
  constructor(message = "Invalid or expired access token") {
    super(message);
    this.name = "InvalidTokenError";
  }
}

// One JWKS fetcher per URL per isolate: jose caches keys and refetches on unknown `kid`.
const jwksCache = new Map<string, JWTVerifyGetKey>();
function remoteJwks(supabaseUrl: string): JWTVerifyGetKey {
  const url = `${supabaseUrl}/auth/v1/.well-known/jwks.json`;
  let jwks = jwksCache.get(url);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(url), { cacheMaxAge: 10 * 60 * 1000, cooldownDuration: 30_000 });
    jwksCache.set(url, jwks);
  }
  return jwks;
}

/**
 * Verifies Supabase access tokens locally (no network call per request).
 *
 * - Asymmetric signing keys (ES256/RS256, the Supabase default for new projects)
 *   are verified against the project's public JWKS.
 * - Legacy HS256 tokens are verified with SUPABASE_JWT_SECRET when it is set.
 *
 * Issuer, audience, expiry and the `authenticated` role are always enforced.
 */
export function createJwtVerifier(options: JwtVerifierOptions): JwtVerifier {
  const issuer = `${options.supabaseUrl}/auth/v1`;
  const secret = options.jwtSecret ? new TextEncoder().encode(options.jwtSecret) : undefined;

  return async (token) => {
    let alg: string | undefined;
    try {
      alg = decodeProtectedHeader(token).alg;
    } catch {
      throw new InvalidTokenError("Malformed access token");
    }

    try {
      const { payload } =
        alg === "HS256"
          ? secret
            ? await jwtVerify(token, secret, { issuer, audience: "authenticated", algorithms: ["HS256"] })
            : (() => {
                throw new InvalidTokenError("HS256 tokens are not accepted (SUPABASE_JWT_SECRET not set)");
              })()
          : await jwtVerify(token, options.jwks ?? remoteJwks(options.supabaseUrl), {
              issuer,
              audience: "authenticated",
              algorithms: ["ES256", "RS256", "EdDSA"],
            });

      if (typeof payload.sub !== "string" || payload.role !== "authenticated") {
        throw new InvalidTokenError("Token is not an authenticated user session");
      }
      return payload as VerifiedClaims;
    } catch (err) {
      if (err instanceof InvalidTokenError) throw err;
      if (err instanceof errors.JWTExpired) throw new InvalidTokenError("Access token expired");
      if (err instanceof errors.JOSEError) throw new InvalidTokenError();
      throw err; // e.g. JWKS endpoint unreachable: surfaces as a 500, not a silent 401
    }
  };
}
