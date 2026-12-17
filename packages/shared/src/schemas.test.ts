import { describe, expect, it } from "vitest";
import {
  createProjectSchema,
  listProjectsQuerySchema,
  passwordSchema,
  signUpSchema,
  updateProjectSchema,
} from "./index";

describe("shared schemas", () => {
  it("coerces and defaults list queries", () => {
    expect(listProjectsQuerySchema.parse({ page: "2" })).toEqual({
      page: 2,
      pageSize: 20,
      order: "desc",
      sort: "createdAt",
    });
    expect(listProjectsQuerySchema.safeParse({ pageSize: "101" }).success).toBe(false);
  });

  it("enforces the password policy", () => {
    expect(passwordSchema.safeParse("abcdefgh").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(false);
    expect(passwordSchema.safeParse("abcd1234").success).toBe(true);
    expect(passwordSchema.safeParse(`a1${"x".repeat(71)}`).success).toBe(false);
  });

  it("checks password confirmation on sign-up", () => {
    const result = signUpSchema.safeParse({
      fullName: "A",
      email: "A@Example.com",
      password: "abcd1234",
      confirmPassword: "abcd12345",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });

  it("trims and defaults project input", () => {
    expect(createProjectSchema.parse({ name: "  x  " })).toEqual({ name: "x", status: "active" });
    expect(updateProjectSchema.safeParse({}).success).toBe(false);
  });
});
