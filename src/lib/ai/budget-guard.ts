// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

export type BudgetCallerTier = "BACKGROUND" | "USER_QA" | "SUPER_ADMIN";

export interface BudgetReadRepository {
  sumMonthlySpendThb(monthStart: Date): Promise<number>;
}

export interface BudgetStatus {
  monthStart: Date;
  currentSpendThb: number;
  softLimitThb: number;
  hardLimitThb: number;
  softAlertTriggered: boolean;
  hardLimitExceeded: boolean;
}

export class BudgetExceededError extends Error {
  readonly statusCode = 429;
  readonly code = "BUDGET_HARD_LIMIT_EXCEEDED";

  constructor(currentSpendThb: number, hardLimitThb: number) {
    super(
      `Monthly AI budget hard limit exceeded (${currentSpendThb.toFixed(2)} / ${hardLimitThb.toFixed(2)} THB).`,
    );
  }
}

export function getMonthStartUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
}

export async function evaluateMonthlyBudget(
  repo: BudgetReadRepository,
  params: {
    softLimitThb: number;
    hardLimitThb: number;
    callerTier: BudgetCallerTier;
    now?: Date;
  },
): Promise<BudgetStatus> {
  const monthStart = getMonthStartUtc(params.now);
  const currentSpendThb = await repo.sumMonthlySpendThb(monthStart);
  const softAlertTriggered = currentSpendThb >= params.softLimitThb;
  const hardLimitExceeded = currentSpendThb >= params.hardLimitThb;

  // Halt automated background ingestion on hard limit while preserving Super Admin diagnostics.
  if (hardLimitExceeded && params.callerTier === "BACKGROUND") {
    throw new BudgetExceededError(currentSpendThb, params.hardLimitThb);
  }

  return {
    monthStart,
    currentSpendThb,
    softLimitThb: params.softLimitThb,
    hardLimitThb: params.hardLimitThb,
    softAlertTriggered,
    hardLimitExceeded,
  };
}
