import { describe, expect, it } from "vitest";
import { InMemoryRateLimiter } from "@/lib/security/rate-limit";

describe("In-memory setup brute-force rate limiter", () => {
  it("blocks after max failed attempts per key, reports retryAfterSec, and resets on success", () => {
    const limiter = new InMemoryRateLimiter({ maxAttempts: 3, windowMs: 60_000 });
    const t0 = 1_000_000;

    expect(limiter.isBlocked("10.0.0.1", t0)).toEqual({
      blocked: false,
      retryAfterSec: 0,
    });

    limiter.recordFailure("10.0.0.1", t0 + 100);
    limiter.recordFailure("10.0.0.1", t0 + 200);
    expect(limiter.isBlocked("10.0.0.1", t0 + 300).blocked).toBe(false);

    limiter.recordFailure("10.0.0.1", t0 + 400);
    const blockedStatus = limiter.isBlocked("10.0.0.1", t0 + 500);
    expect(blockedStatus.blocked).toBe(true);
    expect(blockedStatus.retryAfterSec).toBeGreaterThan(0);

    // Other client IPs remain isolated and unaffected.
    expect(limiter.isBlocked("10.0.0.2", t0 + 500).blocked).toBe(false);

    // Resetting after success clears failures immediately.
    limiter.reset("10.0.0.1");
    expect(limiter.isBlocked("10.0.0.1", t0 + 600)).toEqual({
      blocked: false,
      retryAfterSec: 0,
    });
  });

  it("unblocks automatically once the rate-limit window expires", () => {
    const limiter = new InMemoryRateLimiter({ maxAttempts: 2, windowMs: 10_000 });
    const t0 = 2_000_000;

    limiter.recordFailure("10.0.0.9", t0);
    limiter.recordFailure("10.0.0.9", t0 + 100);
    expect(limiter.isBlocked("10.0.0.9", t0 + 200).blocked).toBe(true);

    expect(limiter.isBlocked("10.0.0.9", t0 + 10_001)).toEqual({
      blocked: false,
      retryAfterSec: 0,
    });
  });
});
