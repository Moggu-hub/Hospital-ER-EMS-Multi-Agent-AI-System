// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

interface RateLimitBucket {
  failures: number;
  resetAtMs: number;
}

export class InMemoryRateLimiter {
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, RateLimitBucket>();

  constructor(options: { maxAttempts: number; windowMs: number }) {
    this.maxAttempts = options.maxAttempts;
    this.windowMs = options.windowMs;
  }

  private pruneExpired(nowMs: number): void {
    if (this.buckets.size <= 1000) {
      return;
    }
    for (const [key, bucket] of this.buckets.entries()) {
      if (nowMs >= bucket.resetAtMs) {
        this.buckets.delete(key);
      }
    }
  }

  isBlocked(
    key: string,
    nowMs = Date.now(),
  ): { blocked: boolean; retryAfterSec: number } {
    const bucket = this.buckets.get(key);
    if (!bucket) {
      return { blocked: false, retryAfterSec: 0 };
    }
    if (nowMs >= bucket.resetAtMs) {
      this.buckets.delete(key);
      return { blocked: false, retryAfterSec: 0 };
    }
    if (bucket.failures < this.maxAttempts) {
      return { blocked: false, retryAfterSec: 0 };
    }
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAtMs - nowMs) / 1000));
    return { blocked: true, retryAfterSec };
  }

  recordFailure(key: string, nowMs = Date.now()): void {
    this.pruneExpired(nowMs);
    const existing = this.buckets.get(key);
    if (!existing || nowMs >= existing.resetAtMs) {
      this.buckets.set(key, {
        failures: 1,
        resetAtMs: nowMs + this.windowMs,
      });
      return;
    }
    existing.failures += 1;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  clear(): void {
    this.buckets.clear();
  }
}

// Protect public /setup endpoint against online brute-force guessing of setup tokens.
export const setupRateLimiter = new InMemoryRateLimiter({
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
});
