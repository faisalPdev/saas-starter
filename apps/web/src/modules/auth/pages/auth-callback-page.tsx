import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { FullPageSpinner } from "@/components/shared/loading-state";
import { AuthCard } from "../components/auth-card";
import { FormAlert } from "../components/form-alert";
import { useAuth } from "../hooks/auth-context";

/**
 * Landing page for email confirmation links. the auth client exchanges the `code`
 * in the URL for a session automatically (detectSessionInUrl + PKCE).
 */
export function AuthCallbackPage() {
  const { status } = useAuth();
  const [params] = useSearchParams();
  const [timedOut, setTimedOut] = useState(false);
  const errorDescription = params.get("error_description");

  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), 8000);
    return () => clearTimeout(id);
  }, []);

  if (status === "authenticated") return <Navigate to="/dashboard" replace />;

  if (errorDescription || (status === "unauthenticated" && timedOut)) {
    return (
      <AuthCard title="Email confirmation" footer={<Link to="/login">Go to sign in</Link>}>
        {/* PKCE links only complete in the browser that started sign-up; the email is still confirmed. */}
        <FormAlert>
          {errorDescription ??
            "We couldn't sign you in automatically. If you just confirmed your email, please sign in."}
        </FormAlert>
      </AuthCard>
    );
  }
  return <FullPageSpinner />;
}
