import type { Role } from "@saas/shared";
import { Navigate, Outlet, useLocation } from "react-router";
import { ErrorState } from "@/components/shared/error-state";
import { FullPageSpinner } from "@/components/shared/loading-state";
import { useMe } from "../api";
import { useAuth } from "../hooks/auth-context";

/** Renders child routes only for signed-in users; otherwise redirects to /login. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "unauthenticated") {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <Outlet />;
}

/**
 * Restricts child routes to the given roles. The role comes from the API
 * (database-backed). This is a UX guard only: the API enforces it on every request.
 */
export function RequireRole({ roles }: { roles: Role[] }) {
  const me = useMe(true);
  if (me.isPending) return <FullPageSpinner />;
  if (me.isError) return <ErrorState error={me.error} onRetry={() => me.refetch()} />;
  if (!roles.includes(me.data.role)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

/** For sign-in/sign-up pages: signed-in users go straight to the app. */
export function RedirectIfAuthenticated() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSpinner />;
  if (status === "authenticated") {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? "/dashboard"} replace />;
  }
  return <Outlet />;
}
