import { describe, expect, it, vi } from "vitest";
import {
  BudgetExceededError,
  evaluateMonthlyBudget,
} from "@/lib/ai/budget-guard";
import { createGeminiService } from "@/lib/ai/gemini-client";
import { calculateGeminiCostThb } from "@/lib/ai/pricing";

describe("AI Pricing & Monthly Budget Guard", () => {
  it("calculates THB cost accurately for Gemini 2.5 models", () => {
    const liteCost = calculateGeminiCostThb("gemini-2.5-flash-lite", 1_000_000, 1_000_000);
    const flashCost = calculateGeminiCostThb("gemini-2.5-flash", 1_000_000, 1_000_000);
    const proCost = calculateGeminiCostThb("gemini-2.5-pro", 1_000_000, 1_000_000);

    expect(liteCost).toBeGreaterThan(0);
    expect(flashCost).toBeGreaterThan(liteCost);
    expect(proCost).toBeGreaterThan(flashCost);
  });

  it("triggers Soft Alert at 1,200 THB and blocks background jobs at 2,000 THB Hard Limit", async () => {
    const softState = await evaluateMonthlyBudget(
      { sumMonthlySpendThb: async () => 1250 },
      { softLimitThb: 1200, hardLimitThb: 2000, callerTier: "BACKGROUND" },
    );
    expect(softState.softAlertTriggered).toBe(true);
    expect(softState.hardLimitExceeded).toBe(false);

    await expect(
      evaluateMonthlyBudget(
        { sumMonthlySpendThb: async () => 2050 },
        { softLimitThb: 1200, hardLimitThb: 2000, callerTier: "BACKGROUND" },
      ),
    ).rejects.toBeInstanceOf(BudgetExceededError);

    const ownerOverride = await evaluateMonthlyBudget(
      { sumMonthlySpendThb: async () => 2050 },
      { softLimitThb: 1200, hardLimitThb: 2000, callerTier: "SUPER_ADMIN" },
    );
    expect(ownerOverride.hardLimitExceeded).toBe(true);
  });

  it("passes dynamic model to GoogleGenAI SDK and logs token usage in THB", async () => {
    const logged: Array<{
      agentId: string | null;
      modelName: string;
      taskType: string;
      inputTokens: number;
      outputTokens: number;
      estimatedCostThb: number;
    }> = [];

    const generateContent = vi.fn(async () => ({
      text: "สรุปผลทดสอบจากข้อมูลอ้างอิง",
      usageMetadata: {
        promptTokenCount: 1500,
        candidatesTokenCount: 500,
      },
    }));

    const ai = createGeminiService({
      sdkClient: { models: { generateContent } },
      usageRepo: {
        sumMonthlySpendThb: async () => 100,
        recordUsage: async (entry) => {
          logged.push(entry);
        },
      },
      softLimitThb: 1200,
      hardLimitThb: 2000,
    });

    const result = await ai.generateText({
      agentId: "agent_ems",
      modelName: "gemini-2.5-flash",
      taskType: "QA_RAG",
      callerTier: "USER_QA",
      contents: "สรุปเคสเมื่อวาน",
      systemInstruction: "Answer with citations only.",
    });

    expect(result.text).toBe("สรุปผลทดสอบจากข้อมูลอ้างอิง");
    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-2.5-flash",
      }),
    );
    expect(logged).toHaveLength(1);
    expect(logged[0]?.inputTokens).toBe(1500);
    expect(logged[0]?.outputTokens).toBe(500);
    expect(logged[0]?.estimatedCostThb).toBeGreaterThan(0);
  });
});
