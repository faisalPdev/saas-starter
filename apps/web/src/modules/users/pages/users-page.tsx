import { type AdminUser, ROLES, type Role } from "@saas/shared";
import { MoreHorizontal, ShieldCheck, ShieldOff, Trash2, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { type Column, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListParams } from "@/hooks/use-list-params";
import { formatDate, formatRelative, initials } from "@/lib/format";
import { useSessionUser } from "@/modules/auth/hooks/auth-context";
import { useDeleteUser, useUpdateUser, useUsers } from "../api";
import { CreateUserDialog } from "../components/create-user-dialog";

const ALL = "all";

export function UsersPage() {
  const me = useSessionUser();
  const { params, update } = useListParams({ sort: "createdAt", filters: ["role"] });
  const role = params.filters.role as Role | undefined;
  const users = useUsers({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search || undefined,
    sort: params.sort as "createdAt",
    order: params.order,
    role,
  });
  const updateUser = useUpdateUser();
  const deleteUser = useDeleteUser();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<AdminUser | undefined>();

  const columns: Column<AdminUser>[] = [
    {
      id: "user",
      header: "User",
      sortKey: "email",
      cell: (u) => (
        <div className="flex items-center gap-3">
          <Avatar className="size-8">
            {u.avatarUrl ? <AvatarImage src={u.avatarUrl} alt="" /> : null}
            <AvatarFallback>{initials(u.fullName, u.email)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-medium">{u.fullName ?? "—"}</p>
            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      id: "role",
      header: "Role",
      cell: (u) => <Badge variant={u.role === "admin" ? "default" : "secondary"}>{u.role}</Badge>,
    },
    {
      id: "status",
      header: "Email",
      className: "hidden md:table-cell",
      cell: (u) => (u.emailConfirmedAt ? "Verified" : <span className="text-muted-foreground">Pending</span>),
    },
    { id: "projects", header: "Projects", className: "hidden md:table-cell tabular-nums", cell: (u) => u.projectCount },
    {
      id: "lastSignIn",
      header: "Last sign-in",
      className: "hidden lg:table-cell",
      cell: (u) => (u.lastSignInAt ? formatRelative(u.lastSignInAt) : "Never"),
    },
    {
      id: "createdAt",
      header: "Joined",
      sortKey: "createdAt",
      className: "hidden lg:table-cell",
      cell: (u) => formatDate(u.createdAt),
    },
    {
      id: "actions",
      header: "",
      className: "w-12 text-right",
      cell: (u) =>
        u.id === me?.id ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${u.email}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {u.role === "admin" ? (
                <DropdownMenuItem onSelect={() => updateUser.mutate({ id: u.id, input: { role: "user" } })}>
                  <ShieldOff /> Remove admin
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => updateUser.mutate({ id: u.id, input: { role: "admin" } })}>
                  <ShieldCheck /> Make admin
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(u)}>
                <Trash2 /> Delete user
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage accounts and roles. Visible to admins only."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus /> Add user
          </Button>
        }
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchInput
          value={params.search}
          onChange={(search) => update({ search })}
          placeholder="Search name or email…"
        />
        <Select value={role ?? ALL} onValueChange={(v) => update({ role: v === ALL ? undefined : v })}>
          <SelectTrigger className="sm:w-36" aria-label="Filter by role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All roles</SelectItem>
            {ROLES.map((r) => (
              <SelectItem key={r} value={r} className="capitalize">
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {users.isError ? (
        <ErrorState error={users.error} onRetry={() => users.refetch()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={users.data?.data}
            rowKey={(u) => u.id}
            isLoading={users.isFetching}
            sort={{ sort: params.sort, order: params.order }}
            onSortChange={(s) => update({ sort: s.sort, order: s.order })}
            empty={<EmptyState icon={Users} title="No users found" />}
          />
          <Pagination
            meta={users.data?.meta}
            onPageChange={(page) => update({ page })}
            onPageSizeChange={(pageSize) => update({ pageSize })}
          />
        </>
      )}

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title="Delete user?"
        description={<>{deleting?.email} and all of their data will be permanently deleted.</>}
        pending={deleteUser.isPending}
        onConfirm={() => deleting && deleteUser.mutate(deleting.id, { onSuccess: () => setDeleting(undefined) })}
      />
    </div>
  );
}
