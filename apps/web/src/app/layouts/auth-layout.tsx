import { Outlet } from "react-router";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { env } from "@/lib/env";

export function AuthLayout() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <p className="text-lg font-semibold">{env.appName}</p>
      <Outlet />
    </div>
  );
}
