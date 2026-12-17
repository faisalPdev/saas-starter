import type { ForgotPasswordInput, SignInInput, SignUpInput } from "@saas/shared";
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";

/**
 * Authentication runs directly against Supabase Auth from the browser.
 * Redirect URLs must be allow-listed in Supabase (Auth > URL Configuration).
 */
const redirectTo = (path: string) => `${window.location.origin}${path}`;

export async function signIn({ email, password }: SignInInput) {
  const { error } = await authClient.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Returns whether the user must confirm their email before signing in. */
export async function signUp({ email, password, fullName }: SignUpInput) {
  const { data, error } = await authClient.signUp({
    email,
    password,
    options: {
      // Display name only. Roles are never read from user metadata.
      data: { full_name: fullName },
      emailRedirectTo: redirectTo("/auth/callback"),
    },
  });
  if (error) throw error;
  return { needsEmailConfirmation: !data.session };
}

export async function resendConfirmation(email: string) {
  const { error } = await authClient.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: redirectTo("/auth/callback") },
  });
  if (error) throw error;
}

export async function requestPasswordReset({ email }: ForgotPasswordInput) {
  const { error } = await authClient.resetPasswordForEmail(email, {
    redirectTo: redirectTo("/reset-password"),
  });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await authClient.updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  await authClient.signOut();
}

/** The server's view of the session, including the database-backed role. */
export const meQueryKey = ["auth", "me"] as const;
export function useMe(enabled: boolean) {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: async () => (await unwrap(api.api.v1.auth.me.$get())).data,
    enabled,
    staleTime: 60_000,
  });
}
