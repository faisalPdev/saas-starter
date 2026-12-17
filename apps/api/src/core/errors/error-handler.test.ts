import { HTTPException } from "hono/http-exception";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError } from "./app-error";
import { toAppError } from "./error-handler";

describe("toAppError", () => {
  it("passes AppErrors through", () => {
    const err = AppError.notFound("Thing");
    expect(toAppError(err)).toBe(err);
  });

  it("maps Postgres errors (including when wrapped by Drizzle)", () => {
    const wrapped = Object.assign(new Error("Failed query"), {
      cause: Object.assign(new Error("dup"), { code: "23505" }),
    });
    expect(toAppError(wrapped)?.code).toBe("CONFLICT");
    expect(toAppError(Object.assign(new Error(), { code: "42501" }))?.code).toBe("FORBIDDEN");
    expect(toAppError(Object.assign(new Error(), { code: "23514" }))?.status).toBe(400);
  });

  it("maps Zod and HTTP exceptions", () => {
    const zodError = z.object({ a: z.string() }).safeParse({}).error;
    expect(toAppError(zodError)?.code).toBe("VALIDATION_ERROR");
    expect(toAppError(new HTTPException(413))?.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("treats unknown errors as internal (returns undefined)", () => {
    expect(toAppError(new Error("boom"))).toBeUndefined();
    expect(toAppError(new HTTPException(502))).toBeUndefined();
  });
});
