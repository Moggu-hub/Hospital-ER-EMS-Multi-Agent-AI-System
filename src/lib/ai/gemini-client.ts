// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { GoogleGenAI } from "@google/genai";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  evaluateMonthlyBudget,
  type BudgetCallerTier,
  type BudgetReadRepository,
} from "@/lib/ai/budget-guard";
import { calculateGeminiCostThb } from "@/lib/ai/pricing";
import { loadRuntimeSystemConfig } from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";

export interface GeminiSdkLike {
  models: {
    generateContent(params: {
      model: string;
      contents: string;
      config?: { systemInstruction?: string };
    }): Promise<{
      text?: string;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    }>;
  };
}

export interface ApiUsageRepository extends BudgetReadRepository {
  recordUsage(input: {
    agentId: string | null;
    modelName: string;
    taskType: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostThb: number;
  }): Promise<void>;
}

export function createGeminiService(deps: {
  sdkClient: GeminiSdkLike;
  usageRepo: ApiUsageRepository;
  softLimitThb: number;
  hardLimitThb: number;
}) {
  return {
    async generateText(params: {
      agentId: string | null;
      modelName: string;
      taskType: string;
      callerTier: BudgetCallerTier;
      contents: string;
      systemInstruction?: string;
    }): Promise<{
      text: string;
      inputTokens: number;
      outputTokens: number;
      estimatedCostThb: number;
      softAlertTriggered: boolean;
    }> {
      const budget = await evaluateMonthlyBudget(deps.usageRepo, {
        softLimitThb: deps.softLimitThb,
        hardLimitThb: deps.hardLimitThb,
        callerTier: params.callerTier,
      });

      const response = await deps.sdkClient.models.generateContent({
        model: params.modelName,
        contents: params.contents,
        ...(params.systemInstruction
          ? { config: { systemInstruction: params.systemInstruction } }
          : {}),
      });

      const inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
      const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
      const estimatedCostThb = calculateGeminiCostThb(
        params.modelName,
        inputTokens,
        outputTokens,
      );

      await deps.usageRepo.recordUsage({
        agentId: params.agentId,
        modelName: params.modelName,
        taskType: params.taskType,
        inputTokens,
        outputTokens,
        estimatedCostThb,
      });

      return {
        text: response.text ?? "",
        inputTokens,
        outputTokens,
        estimatedCostThb,
        softAlertTriggered: budget.softAlertTriggered,
      };
    },
  };
}

export function createPrismaUsageRepo(db: PrismaClient): ApiUsageRepository {
  return {
    async sumMonthlySpendThb(monthStart: Date): Promise<number> {
      const agg = await db.apiUsageLog.aggregate({
        where: { createdAt: { gte: monthStart } },
        _sum: { estimatedCostThb: true },
      });
      return Number(agg._sum.estimatedCostThb ?? 0);
    },
    async recordUsage(input) {
      await db.apiUsageLog.create({
        data: {
          agentId: input.agentId,
          modelName: input.modelName,
          taskType: input.taskType,
          inputTokens: input.inputTokens,
          outputTokens: input.outputTokens,
          estimatedCostThb: input.estimatedCostThb,
        },
      });
    },
  };
}

export async function createDefaultGeminiService(db: PrismaClient = getDb()) {
  const env = getEnv();
  const runtime = await loadRuntimeSystemConfig(
    createPrismaSystemConfigRepo(db),
    env,
  );
  // Official Google Gen AI SDK initialized strictly with Paid Tier GEMINI_API_KEY.
  const sdkClient = new GoogleGenAI({ apiKey: runtime.geminiApiKey });
  return createGeminiService({
    sdkClient,
    usageRepo: createPrismaUsageRepo(db),
    softLimitThb: runtime.budgetSoftLimitThb,
    hardLimitThb: runtime.budgetHardLimitThb,
  });
}
