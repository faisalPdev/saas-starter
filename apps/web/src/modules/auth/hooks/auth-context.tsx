import type { Session } from "@supabase/auth-js";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  /** True after the user opened a password-recovery link. */
  isPasswordRecovery: boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "loading", session: null, isPasswordRecovery: false });

  useEffect(() => {
    // onAuthStateChange fires INITIAL_SESSION first, so no separate getSession call is needed.
    const { data } = authClient.onAuthStateChange((event, session) => {
      setState((prev) => ({
        status: session ? "authenticated" : "unauthenticated",
        session,
        isPasswordRecovery: event === "PASSWORD_RECOVERY" || (prev.isPasswordRecovery && event !== "SIGNED_OUT"),
      }));
      if (event === "SIGNED_OUT") {
        // Never show one user's cached data to the next.
        queryClient.clear();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  return <AuthContext value={state}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Convenience accessor for the signed-in user's basic identity. */
export function useSessionUser() {
  const { session } = useAuth();
  return useMemo(
    () =>
      session
        ? {
            id: session.user.id,
            email: session.user.email ?? "",
            fullName: (session.user.user_metadata?.full_name as string | undefined) ?? null,
          }
        : null,
    [session],
  );
}
