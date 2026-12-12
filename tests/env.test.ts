import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

function buildValidEnv(): Record<string, string> {
  return {
    DATABASE_URL: "postgresql://er_user:test_pass@localhost:5432/er_db",
    APP_ENCRYPTION_KEY: "0123456789abcdef".repeat(4),
    SESSION_SECRET: "session-secret-value-at-least-32-chars",
    LINE_LOGIN_CHANNEL_ID: "2000000000",
    LINE_LOGIN_CHANNEL_SECRET: "test_line_login_secret_value_1234",
    SUPER_ADMIN_LINE_USER_ID: "U1234567890abcdef1234567890abcdef",
    GEMINI_API_KEY: "test_paid_tier_gemini_key_placeholder",
  };
}

describe("Environment configuration loader", () => {
  it("parses valid required secrets and applies default budget and doc-worker settings", () => {
    const config = parseEnv(buildValidEnv());

    expect(config.DATABASE_URL).toContain("postgresql://");
    expect(config.BUDGET_SOFT_LIMIT_THB).toBe(1200);
    expect(config.BUDGET_HARD_LIMIT_THB).toBe(2000);
    expect(config.DOC_WORKER_URL).toBe("http://doc-worker:8000");
  });

  it("fails fast when required secrets are missing", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({})).toThrow(/APP_ENCRYPTION_KEY/);
    expect(() => parseEnv({})).toThrow(/GEMINI_API_KEY/);
  });

  it("rejects invalid encryption key length or short session secret", () => {
    const badHex = { ...buildValidEnv(), APP_ENCRYPTION_KEY: "short_hex" };
    expect(() => parseEnv(badHex)).toThrow(/APP_ENCRYPTION_KEY/);

    const shortSession = { ...buildValidEnv(), SESSION_SECRET: "too_short" };
    expect(() => parseEnv(shortSession)).toThrow(/SESSION_SECRET/);
  });

  it("rejects hard budget limit lower than soft budget limit", () => {
    const invertedBudget = {
      ...buildValidEnv(),
      BUDGET_SOFT_LIMIT_THB: "1500",
      BUDGET_HARD_LIMIT_THB: "1000",
    };

    expect(() => parseEnv(invertedBudget)).toThrow(/BUDGET_HARD_LIMIT_THB/);
  });
});
