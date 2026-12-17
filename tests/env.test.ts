import { describe, expect, it } from "vitest";
import { hasCompleteEnvExternalSecrets, parseEnv } from "@/lib/env";

function buildBootstrapEnv(): Record<string, string> {
  return {
    DATABASE_URL: "postgresql://er_user:test_pass@localhost:5432/er_db",
    APP_ENCRYPTION_KEY: "0123456789abcdef".repeat(4),
    SESSION_SECRET: "session-secret-value-at-least-32-chars",
  };
}

function buildValidEnv(): Record<string, string> {
  return {
    ...buildBootstrapEnv(),
    LINE_LOGIN_CHANNEL_ID: "2000000000",
    LINE_LOGIN_CHANNEL_SECRET: "test_line_login_secret_value_1234",
    SUPER_ADMIN_LINE_USER_ID: "U1234567890abcdef1234567890abcdef",
    GEMINI_API_KEY: "test_paid_tier_gemini_key_placeholder",
  };
}

describe("Environment configuration loader", () => {
  it("parses bootstrap-only environment without external secrets and applies defaults", () => {
    const config = parseEnv({
      ...buildBootstrapEnv(),
      APP_DOMAIN: "   ",
      LINE_LOGIN_CHANNEL_ID: "",
      LINE_LOGIN_CHANNEL_SECRET: "  ",
      SUPER_ADMIN_LINE_USER_ID: "",
      GEMINI_API_KEY: "",
    });

    expect(config.DATABASE_URL).toContain("postgresql://");
    expect(config.APP_DOMAIN).toBeUndefined();
    expect(config.LINE_LOGIN_CHANNEL_ID).toBeUndefined();
    expect(config.LINE_LOGIN_CHANNEL_SECRET).toBeUndefined();
    expect(config.SUPER_ADMIN_LINE_USER_ID).toBeUndefined();
    expect(config.GEMINI_API_KEY).toBeUndefined();
    expect(config.BUDGET_SOFT_LIMIT_THB).toBe(1200);
    expect(config.BUDGET_HARD_LIMIT_THB).toBe(2000);
    expect(config.DOC_WORKER_URL).toBe("http://doc-worker:8000");
    expect(hasCompleteEnvExternalSecrets(config)).toBe(false);
  });

  it("detects when all optional external secrets are provided via environment", () => {
    const full = parseEnv(buildValidEnv());
    expect(hasCompleteEnvExternalSecrets(full)).toBe(true);

    const partial = parseEnv({
      ...buildBootstrapEnv(),
      LINE_LOGIN_CHANNEL_ID: "2000000000",
      GEMINI_API_KEY: "test_paid_tier_gemini_key_placeholder",
    });
    expect(hasCompleteEnvExternalSecrets(partial)).toBe(false);
  });

  it("fails fast when required bootstrap secrets are missing", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({})).toThrow(/APP_ENCRYPTION_KEY/);
    expect(() => parseEnv({})).toThrow(/SESSION_SECRET/);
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
