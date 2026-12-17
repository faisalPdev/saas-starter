import { cn } from "cn";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SkeletonRows } from "./loading-state";

export interface Column<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Server-side sort key; makes the header clickable. */
  sortKey?: string;
  className?: string;
}

export interface SortState {
  sort: string;
  order: "asc" | "desc";
}

/**
 * Presentational table for server-paginated data. Sorting, filtering and paging
 * happen in the API; this only renders rows and reports header clicks.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading,
  empty,
  sort,
  onSortChange,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  isLoading?: boolean;
  empty: ReactNode;
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;
}) {
  if (isLoading && !rows) return <SkeletonRows />;
  if (!rows?.length) return <>{empty}</>;

  const toggle = (key: string) =>
    onSortChange?.({
      sort: key,
      order: sort?.sort === key && sort.order === "asc" ? "desc" : "asc",
    });

  return (
    <div className={cn("rounded-md border", isLoading && "opacity-60 transition-opacity")}>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((col) => {
              const active = col.sortKey && sort?.sort === col.sortKey;
              const Icon = !active ? ArrowUpDown : sort?.order === "asc" ? ArrowUp : ArrowDown;
              return (
                <TableHead
                  key={col.id}
                  className={col.className}
                  aria-sort={active ? (sort?.order === "asc" ? "ascending" : "descending") : undefined}
                >
                  {col.sortKey && onSortChange ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-foreground"
                      onClick={() => toggle(col.sortKey as string)}
                    >
                      {col.header}
                      <Icon className="size-3.5" aria-hidden />
                    </button>
                  ) : (
                    col.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map((col) => (
                <TableCell key={col.id} className={col.className}>
                  {col.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
