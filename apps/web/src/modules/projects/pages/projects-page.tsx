import { PROJECT_STATUSES, type Project, type ProjectStatus } from "@saas/shared";
import { FolderKanban, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { type Column, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListParams } from "@/hooks/use-list-params";
import { formatDate } from "@/lib/format";
import { useDeleteProject, useProjects } from "../api";
import { ProjectFormDialog } from "../components/project-form-dialog";
import { ProjectStatusBadge, STATUS_LABELS } from "../components/project-status-badge";

const ALL = "all";

export function ProjectsPage() {
  const { params, update } = useListParams({ sort: "createdAt", filters: ["status"] });
  const status = params.filters.status as ProjectStatus | undefined;
  const projects = useProjects({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search || undefined,
    sort: params.sort as "createdAt",
    order: params.order,
    status,
  });

  const [editing, setEditing] = useState<Project | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Project | undefined>();
  const remove = useDeleteProject();

  const columns: Column<Project>[] = [
    {
      id: "name",
      header: "Name",
      sortKey: "name",
      cell: (p) => (
        <div className="max-w-xs">
          <p className="truncate font-medium">{p.name}</p>
          {p.description ? <p className="truncate text-xs text-muted-foreground">{p.description}</p> : null}
        </div>
      ),
    },
    { id: "status", header: "Status", cell: (p) => <ProjectStatusBadge status={p.status} /> },
    {
      id: "createdAt",
      header: "Created",
      sortKey: "createdAt",
      className: "hidden md:table-cell",
      cell: (p) => formatDate(p.createdAt),
    },
    {
      id: "updatedAt",
      header: "Updated",
      sortKey: "updatedAt",
      className: "hidden lg:table-cell",
      cell: (p) => formatDate(p.updatedAt),
    },
    {
      id: "actions",
      header: "",
      className: "w-12 text-right",
      cell: (p) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() => {
                setEditing(p);
                setFormOpen(true);
              }}
            >
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(p)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  const filtered = Boolean(params.search || status);
  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        description="Your private projects."
        actions={
          <Button onClick={openCreate}>
            <Plus /> New project
          </Button>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchInput value={params.search} onChange={(search) => update({ search })} placeholder="Search projects…" />
        <Select value={status ?? ALL} onValueChange={(v) => update({ status: v === ALL ? undefined : v })}>
          <SelectTrigger className="sm:w-40" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {PROJECT_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {projects.isError ? (
        <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={projects.data?.data}
            rowKey={(p) => p.id}
            isLoading={projects.isFetching}
            sort={{ sort: params.sort, order: params.order }}
            onSortChange={(s) => update({ sort: s.sort, order: s.order })}
            empty={
              filtered ? (
                <EmptyState
                  icon={FolderKanban}
                  title="No matching projects"
                  description="Try a different search or filter."
                />
              ) : (
                <EmptyState
                  icon={FolderKanban}
                  title="No projects yet"
                  description="Create your first project to get started."
                  action={
                    <Button onClick={openCreate}>
                      <Plus /> New project
                    </Button>
                  }
                />
              )
            }
          />
          <Pagination
            meta={projects.data?.meta}
            onPageChange={(page) => update({ page })}
            onPageSizeChange={(pageSize) => update({ pageSize })}
          />
        </>
      )}

      <ProjectFormDialog open={formOpen} onOpenChange={setFormOpen} project={editing} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title="Delete project?"
        description={<>“{deleting?.name}” will be permanently deleted. This cannot be undone.</>}
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(undefined) })}
      />
    </div>
  );
}
