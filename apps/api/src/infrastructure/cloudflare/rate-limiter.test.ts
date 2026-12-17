import { describe, expect, it, vi } from "vitest";
import { createMemoryRateLimiter } from "./rate-limiter";

describe("memory rate limiter", () => {
  it("allows up to the limit per window, per key", async () => {
    const limiter = createMemoryRateLimiter(2, 60);
    expect((await limiter.limit("a")).success).toBe(true);
    expect((await limiter.limit("a")).success).toBe(true);
    expect((await limiter.limit("a")).success).toBe(false);
    expect((await limiter.limit("b")).success).toBe(true);
  });

  it("resets after the window", async () => {
    vi.useFakeTimers();
    try {
      const limiter = createMemoryRateLimiter(1, 10);
      await limiter.limit("a");
      expect((await limiter.limit("a")).success).toBe(false);
      vi.advanceTimersByTime(10_001);
      expect((await limiter.limit("a")).success).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
