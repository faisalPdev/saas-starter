import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { createJwtVerifier, InvalidTokenError } from "./jwt";

const supabaseUrl = "https://project.supabase.co";
const issuer = `${supabaseUrl}/auth/v1`;

let privateKey: CryptoKey;
let verifier: ReturnType<typeof createJwtVerifier>;

const sign = (claims: Record<string, unknown>, key: CryptoKey = privateKey, kid = "key-1") =>
  new SignJWT({ role: "authenticated", ...claims })
    .setProtectedHeader({ alg: "ES256", kid })
    .setIssuer(issuer)
    .setAudience("authenticated")
    .setExpirationTime("5m")
    .sign(key);

beforeAll(async () => {
  // Asymmetric signing keys (ES256) are the default for new Supabase projects.
  const pair = await generateKeyPair("ES256", { extractable: true });
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "key-1", alg: "ES256", use: "sig" };
  verifier = createJwtVerifier({ supabaseUrl, jwks: createLocalJWKSet({ keys: [jwk] }) });
});

describe("createJwtVerifier (JWKS / ES256)", () => {
  it("accepts a valid token", async () => {
    const claims = await verifier(await sign({ sub: "user-1", email: "a@b.c" }));
    expect(claims).toMatchObject({ sub: "user-1", email: "a@b.c", role: "authenticated" });
  });

  it("rejects tokens signed by an unknown key", async () => {
    const other = await generateKeyPair("ES256");
    await expect(verifier(await sign({ sub: "u" }, other.privateKey))).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it("rejects HS256 tokens when no legacy secret is configured", async () => {
    const hs = await new SignJWT({ sub: "u", role: "authenticated" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(issuer)
      .setAudience("authenticated")
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode("x".repeat(32)));
    await expect(verifier(hs)).rejects.toThrow(/HS256/);
  });

  it("rejects 'alg: none' tokens", async () => {
    const header = btoa(JSON.stringify({ alg: "none" })).replace(/=/g, "");
    const payload = btoa(
      JSON.stringify({ sub: "u", role: "authenticated", iss: issuer, aud: "authenticated" }),
    ).replace(/=/g, "");
    await expect(verifier(`${header}.${payload}.`)).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it("requires a subject and the authenticated role", async () => {
    await expect(verifier(await sign({}))).rejects.toBeInstanceOf(InvalidTokenError);
    await expect(verifier(await sign({ sub: "u", role: "service_role" }))).rejects.toBeInstanceOf(InvalidTokenError);
  });
});
