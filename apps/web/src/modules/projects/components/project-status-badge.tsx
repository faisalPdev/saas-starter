import type { ProjectStatus } from "@saas/shared";
import { Badge } from "@/components/ui/badge";

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  paused: "Paused",
  archived: "Archived",
};

const VARIANTS = { active: "default", paused: "secondary", archived: "outline" } as const;

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant={VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>;
}
