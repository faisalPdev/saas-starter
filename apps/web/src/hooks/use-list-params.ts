import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";

export interface ListParams {
  page: number;
  pageSize: number;
  search: string;
  sort: string;
  order: "asc" | "desc";
  filters: Record<string, string>;
}

/**
 * List state (pagination, search, sort, filters) kept in the URL, so views are
 * shareable and survive reloads. Changing anything but the page resets to page 1.
 */
export function useListParams(defaults: {
  sort: string;
  order?: "asc" | "desc";
  pageSize?: number;
  filters?: string[];
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filterList = defaults.filters?.join(",") ?? "";

  const params: ListParams = useMemo(() => {
    const filters: Record<string, string> = {};
    for (const key of filterList.split(",").filter(Boolean)) {
      const v = searchParams.get(key);
      if (v) filters[key] = v;
    }
    return {
      page: Math.max(1, Number(searchParams.get("page")) || 1),
      pageSize: Number(searchParams.get("pageSize")) || defaults.pageSize || 10,
      search: searchParams.get("search") ?? "",
      sort: searchParams.get("sort") ?? defaults.sort,
      order: (searchParams.get("order") as "asc" | "desc" | null) ?? defaults.order ?? "desc",
      filters,
    };
  }, [searchParams, defaults.sort, defaults.order, defaults.pageSize, filterList]);

  const update = useCallback(
    (changes: Record<string, string | number | undefined>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v === undefined || v === "") next.delete(k);
            else next.set(k, String(v));
          }
          if (!("page" in changes)) next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return { params, update };
}
