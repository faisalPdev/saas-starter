import { describe, expect, it } from "vitest";
import { likePattern, paginationMeta, toLimitOffset } from "./pagination";

describe("pagination helpers", () => {
  it("converts page numbers to limit/offset", () => {
    expect(toLimitOffset(1, 20)).toEqual({ limit: 20, offset: 0 });
    expect(toLimitOffset(3, 10)).toEqual({ limit: 10, offset: 20 });
  });

  it("computes metadata with at least one page", () => {
    expect(paginationMeta(1, 20, 0)).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
    expect(paginationMeta(2, 20, 41)).toEqual({ page: 2, pageSize: 20, total: 41, totalPages: 3 });
  });

  it("escapes LIKE wildcards", () => {
    expect(likePattern("50%_off\\")).toBe("%50\\%\\_off\\\\%");
  });
});
