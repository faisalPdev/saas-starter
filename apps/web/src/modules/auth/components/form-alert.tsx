import { cn } from "cn";
import type { ReactNode } from "react";

export function FormAlert({ variant = "error", children }: { variant?: "error" | "success"; children: ReactNode }) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "rounded-md border px-3 py-2 text-sm",
        variant === "error"
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      )}
    >
      {children}
    </div>
  );
}
