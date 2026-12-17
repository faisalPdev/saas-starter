import type { AuthContext } from "../../core/types/env";
import type { Session } from "./auth.schema";

/** The verified identity of the caller, with its database-backed role. */
export function getSession(auth: AuthContext): Session {
  return {
    userId: auth.userId,
    email: auth.email,
    role: auth.role,
    sessionId: typeof auth.claims.session_id === "string" ? auth.claims.session_id : null,
    expiresAt: auth.claims.exp ? new Date(auth.claims.exp * 1000).toISOString() : null,
  };
}
