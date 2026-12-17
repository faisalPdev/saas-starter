import type { Role } from "@saas/shared";
import { FolderKanban, LayoutDashboard, type LucideIcon, Users } from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Only shown to these roles (UX only: the API enforces access). */
  roles?: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/admin/users", label: "Users", icon: Users, roles: ["admin"] },
];
