// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

export const GEMINI_ALLOWED_MODELS = [
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
] as const;

export type GeminiModelName = (typeof GEMINI_ALLOWED_MODELS)[number];

interface ModelRateUsdPerMillion {
  inputUsd: number;
  outputUsd: number;
}

const THB_PER_USD = 35;

const MODEL_RATES = new Map<string, ModelRateUsdPerMillion>([
  ["gemini-2.5-flash-lite", { inputUsd: 0.1, outputUsd: 0.4 }],
  ["gemini-2.5-flash", { inputUsd: 0.3, outputUsd: 2.5 }],
  ["gemini-2.5-pro", { inputUsd: 1.25, outputUsd: 10.0 }],
]);

const FALLBACK_RATE: ModelRateUsdPerMillion = {
  inputUsd: 0.3,
  outputUsd: 2.5,
};

export function calculateGeminiCostThb(
  modelName: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const rate = MODEL_RATES.get(modelName) ?? FALLBACK_RATE;
  const safeIn = Math.max(0, inputTokens);
  const safeOut = Math.max(0, outputTokens);
  const usdCost =
    (safeIn / 1_000_000) * rate.inputUsd +
    (safeOut / 1_000_000) * rate.outputUsd;
  return Number((usdCost * THB_PER_USD).toFixed(4));
}
