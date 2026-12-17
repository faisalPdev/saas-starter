import { PROJECT_STATUSES } from "@saas/shared";
import { ArrowRight, FolderKanban } from "lucide-react";
import { Link } from "react-router";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelative } from "@/lib/format";
import { useSessionUser } from "@/modules/auth/hooks/auth-context";
import { useProjectStats } from "@/modules/projects/api";
import { ProjectStatusBadge, STATUS_LABELS } from "@/modules/projects/components/project-status-badge";

export function DashboardPage() {
  const user = useSessionUser();
  const stats = useProjectStats();
  const firstName = user?.fullName?.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description="Here's an overview of your workspace."
      />

      {stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => stats.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total projects" value={stats.data?.total} />
            {PROJECT_STATUSES.map((s) => (
              <StatCard key={s} label={STATUS_LABELS[s]} value={stats.data?.byStatus[s]} />
            ))}
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Recent activity</CardTitle>
                <CardDescription>Your most recently updated projects.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link to="/projects">
                  View all <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {stats.isPending ? (
                <div className="space-y-3">
                  <Skeleton className="h-10" />
                  <Skeleton className="h-10" />
                </div>
              ) : stats.data.recent.length === 0 ? (
                <EmptyState
                  icon={FolderKanban}
                  title="No projects yet"
                  action={
                    <Button asChild>
                      <Link to="/projects">Create a project</Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y">
                  {stats.data.recent.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">Updated {formatRelative(p.updatedAt)}</p>
                      </div>
                      <ProjectStatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | undefined }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">
          {value === undefined ? <Skeleton className="h-9 w-12" /> : value}
        </CardTitle>
      </CardHeader>
    </Card>
  );
}
