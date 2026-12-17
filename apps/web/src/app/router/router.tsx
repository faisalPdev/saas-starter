import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "@/app/layouts/app-layout";
import { AuthLayout } from "@/app/layouts/auth-layout";
import { FullPageSpinner } from "@/components/shared/loading-state";
import { RedirectIfAuthenticated, RequireAuth, RequireRole } from "@/modules/auth/components/route-guards";
import { AuthCallbackPage } from "@/modules/auth/pages/auth-callback-page";
import { ForgotPasswordPage } from "@/modules/auth/pages/forgot-password-page";
import { LoginPage } from "@/modules/auth/pages/login-page";
import { RegisterPage } from "@/modules/auth/pages/register-page";
import { ResetPasswordPage } from "@/modules/auth/pages/reset-password-page";
import { VerifyEmailPage } from "@/modules/auth/pages/verify-email-page";
import { NotFoundPage, RouteError } from "./route-error";

// Authenticated feature pages are code-split; auth pages stay in the main chunk.
const lazyPage =
  <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  async () => ({
    Component: (await load())[name],
  });

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    hydrateFallbackElement: <FullPageSpinner />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      {
        element: <AuthLayout />,
        children: [
          {
            element: <RedirectIfAuthenticated />,
            children: [
              { path: "login", element: <LoginPage /> },
              { path: "register", element: <RegisterPage /> },
              { path: "forgot-password", element: <ForgotPasswordPage /> },
              { path: "verify-email", element: <VerifyEmailPage /> },
            ],
          },
          { path: "reset-password", element: <ResetPasswordPage /> },
          { path: "auth/callback", element: <AuthCallbackPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              {
                path: "dashboard",
                lazy: lazyPage(() => import("@/modules/dashboard/pages/dashboard-page"), "DashboardPage"),
              },
              {
                path: "projects",
                lazy: lazyPage(() => import("@/modules/projects/pages/projects-page"), "ProjectsPage"),
              },
              { path: "profile", lazy: lazyPage(() => import("@/modules/profile/pages/profile-page"), "ProfilePage") },
              {
                element: <RequireRole roles={["admin"]} />,
                children: [
                  {
                    path: "admin/users",
                    lazy: lazyPage(() => import("@/modules/users/pages/users-page"), "UsersPage"),
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
