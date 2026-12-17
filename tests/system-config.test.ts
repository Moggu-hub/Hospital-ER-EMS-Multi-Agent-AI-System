import { describe, expect, it } from "vitest";
import type { AuditLogRecordInput, AuditWriter } from "@/lib/audit";
import {
  completeInitialSetup,
  getMaskedSystemSettings,
  issueOneTimeSetupToken,
  loadBudgetLimits,
  loadRuntimeSystemConfig,
  resolveSetupState,
  SETUP_TOKEN_TTL_MS,
  SYSTEM_CONFIG_ID,
  SystemConfigError,
  updateSystemSettingsAdmin,
  type SystemConfigRecord,
  type SystemConfigRepository,
} from "@/lib/config/system-config";
import { parseEnv, type AppEnv } from "@/lib/env";
import type { AuthenticatedActor } from "@/lib/rbac";
import { decryptSecret, sha256Hex } from "@/lib/security/crypto";
import {
  initialSetupSchema,
  updateSystemSettingsSchema,
} from "@/lib/validation/system-config";

const ENC_KEY = "0123456789abcdef".repeat(4);
const OWNER_LINE_ID = "U1234567890abcdef1234567890abcdef";
const OTHER_LINE_ID = "Uabcdef1234567890abcdef1234567890";

function makeBootstrapEnv(overrides?: Record<string, string>): AppEnv {
  return parseEnv({
    DATABASE_URL: "postgresql://er_user:test_pass@localhost:5432/er_db",
    APP_ENCRYPTION_KEY: ENC_KEY,
    SESSION_SECRET: "session-secret-value-at-least-32-chars",
    APP_DOMAIN: "er-ai.example.com",
    ...overrides,
  });
}

function makeFullEnv(): AppEnv {
  return makeBootstrapEnv({
    LINE_LOGIN_CHANNEL_ID: "2000000001",
    LINE_LOGIN_CHANNEL_SECRET: "env_line_login_secret_value_1234",
    SUPER_ADMIN_LINE_USER_ID: OWNER_LINE_ID,
    GEMINI_API_KEY: "test_env_paid_tier_gemini_placeholder",
    BUDGET_SOFT_LIMIT_THB: "1500",
    BUDGET_HARD_LIMIT_THB: "2500",
  });
}

const SUPER_ADMIN_ACTOR: AuthenticatedActor = {
  id: "usr_super",
  lineUserId: OWNER_LINE_ID,
  displayName: "Dr. Owner",
  role: "SUPER_ADMIN",
  status: "ACTIVE",
  scopes: [],
};

const REGULAR_ADMIN_ACTOR: AuthenticatedActor = {
  id: "usr_admin",
  lineUserId: "U22222222222222222222222222222222",
  displayName: "EMS Admin",
  role: "ADMIN_WHITELIST",
  status: "ACTIVE",
  scopes: [{ agentId: "agent_ems", canEditDb: true, canExportDb: true }],
};

const NORMAL_USER_ACTOR: AuthenticatedActor = {
  id: "usr_normal",
  lineUserId: "U33333333333333333333333333333333",
  displayName: "ER User",
  role: "USER",
  status: "ACTIVE",
  scopes: [{ agentId: "agent_ems", canEditDb: false, canExportDb: false }],
};

const PENDING_SUPER_ACTOR: AuthenticatedActor = {
  ...SUPER_ADMIN_ACTOR,
  status: "PENDING",
};

function createMockSystemConfigRepo(options?: {
  initialRecord?: SystemConfigRecord | null;
  simulateAtomicRace?: boolean;
}) {
  let record: SystemConfigRecord | null = options?.initialRecord ?? null;
  const audits: AuditLogRecordInput[] = [];
  const users: Array<{
    id: string;
    lineUserId: string;
    role: string;
    status: string;
  }> = [];

  const auditWriter: AuditWriter = {
    auditLog: {
      create: async ({ data }) => {
        audits.push(data);
        return { id: `audit_${audits.length}` };
      },
    },
  };

  function upsertSuperAdminUser(lineUserId: string): string {
    const existing = users.find((u) => u.lineUserId === lineUserId);
    if (existing) {
      existing.role = "SUPER_ADMIN";
      existing.status = "ACTIVE";
      return existing.id;
    }
    const created = {
      id: `usr_${users.length + 1}`,
      lineUserId,
      role: "SUPER_ADMIN",
      status: "ACTIVE",
    };
    users.push(created);
    return created.id;
  }

  const repo: SystemConfigRepository = {
    async findConfig() {
      return record ? { ...record } : null;
    },
    async issueSetupTokenHash({ tokenHash, expiresAt, now }) {
      if (record?.setupCompletedAt) {
        return "already_completed";
      }
      record = {
        id: SYSTEM_CONFIG_ID,
        lineLoginChannelId: record?.lineLoginChannelId ?? null,
        encryptedLineLoginSecret: record?.encryptedLineLoginSecret ?? null,
        superAdminLineUserId: record?.superAdminLineUserId ?? null,
        encryptedGeminiApiKey: record?.encryptedGeminiApiKey ?? null,
        budgetSoftLimitThb: record?.budgetSoftLimitThb ?? 1200,
        budgetHardLimitThb: record?.budgetHardLimitThb ?? 2000,
        setupTokenHash: tokenHash,
        setupTokenExpiresAt: expiresAt,
        setupCompletedAt: null,
        createdAt: record?.createdAt ?? now,
        updatedAt: now,
      };
      return "issued";
    },
    async completeSetupAtomically(input) {
      if (options?.simulateAtomicRace) {
        return { status: "already_completed" };
      }
      if (!record || record.setupCompletedAt) {
        return { status: "already_completed" };
      }
      if (
        record.setupTokenHash !== input.expectedTokenHash ||
        !record.setupTokenExpiresAt ||
        record.setupTokenExpiresAt.getTime() <= input.now.getTime()
      ) {
        return { status: "invalid_or_expired_token" };
      }
      const nextRecord: SystemConfigRecord = {
        ...record,
        lineLoginChannelId: input.lineLoginChannelId,
        encryptedLineLoginSecret: input.encryptedLineLoginSecret,
        superAdminLineUserId: input.superAdminLineUserId,
        encryptedGeminiApiKey: input.encryptedGeminiApiKey,
        budgetSoftLimitThb: input.budgetSoftLimitThb,
        budgetHardLimitThb: input.budgetHardLimitThb,
        setupTokenHash: null,
        setupTokenExpiresAt: null,
        setupCompletedAt: input.now,
        updatedAt: input.now,
      };
      record = nextRecord;
      const actorUserId = upsertSuperAdminUser(input.superAdminLineUserId);
      await input.writeAudit(auditWriter, actorUserId, nextRecord);
      return { status: "completed", record: { ...nextRecord } };
    },
    async updateSettingsWithAudit(input) {
      const before = record ? { ...record } : null;
      const now = input.now;
      const nextRecord: SystemConfigRecord = {
        id: SYSTEM_CONFIG_ID,
        lineLoginChannelId: input.lineLoginChannelId,
        encryptedLineLoginSecret: input.encryptedLineLoginSecret,
        superAdminLineUserId: input.superAdminLineUserId,
        encryptedGeminiApiKey: input.encryptedGeminiApiKey,
        budgetSoftLimitThb: input.budgetSoftLimitThb,
        budgetHardLimitThb: input.budgetHardLimitThb,
        setupTokenHash: null,
        setupTokenExpiresAt: null,
        setupCompletedAt: before?.setupCompletedAt ?? now,
        createdAt: before?.createdAt ?? now,
        updatedAt: now,
      };
      record = nextRecord;
      upsertSuperAdminUser(input.superAdminLineUserId);
      await input.writeAudit(auditWriter, before, nextRecord);
      return { ...nextRecord };
    },
  };

  return {
    repo,
    getRecord: () => record,
    audits,
    users,
  };
}

describe("SystemConfig setup wizard, one-time token & runtime settings", () => {
  it("resolves setup state across unconfigured, database-configured, and env-configured", () => {
    const bootstrapEnv = makeBootstrapEnv();
    const fullEnv = makeFullEnv();
    const now = new Date("2026-12-17T10:00:00Z");

    expect(resolveSetupState(null, bootstrapEnv, now)).toEqual({
      setupCompleted: false,
      source: "unconfigured",
      hasActiveSetupToken: false,
    });

    expect(resolveSetupState(null, fullEnv, now)).toEqual({
      setupCompleted: true,
      source: "env",
      hasActiveSetupToken: false,
    });

    const withActiveToken: SystemConfigRecord = {
      id: SYSTEM_CONFIG_ID,
      lineLoginChannelId: null,
      encryptedLineLoginSecret: null,
      superAdminLineUserId: null,
      encryptedGeminiApiKey: null,
      budgetSoftLimitThb: 1200,
      budgetHardLimitThb: 2000,
      setupTokenHash: "abc",
      setupTokenExpiresAt: new Date("2026-12-17T10:30:00Z"),
      setupCompletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    expect(resolveSetupState(withActiveToken, bootstrapEnv, now)).toEqual({
      setupCompleted: false,
      source: "unconfigured",
      hasActiveSetupToken: true,
    });

    const completed: SystemConfigRecord = {
      ...withActiveToken,
      setupTokenHash: null,
      setupTokenExpiresAt: null,
      setupCompletedAt: now,
    };
    expect(resolveSetupState(completed, fullEnv, now)).toEqual({
      setupCompleted: true,
      source: "database",
      hasActiveSetupToken: false,
    });
  });

  it("issues one-time setup token as SHA-256 hash only with 60-minute TTL and respects locks", async () => {
    const { repo, getRecord } = createMockSystemConfigRepo();
    const now = new Date("2026-12-17T10:00:00Z");

    const issued = await issueOneTimeSetupToken(repo, {
      hasEnvExternalSecrets: false,
      now,
    });
    expect(issued.status).toBe("issued");
    if (issued.status !== "issued") {
      throw new Error("Expected issued status");
    }
    expect(issued.rawToken.length).toBeGreaterThanOrEqual(32);
    expect(issued.expiresAt.getTime()).toBe(now.getTime() + SETUP_TOKEN_TTL_MS);

    const saved = getRecord();
    expect(saved?.setupTokenHash).toBe(sha256Hex(issued.rawToken));
    expect(saved?.setupTokenHash).not.toBe(issued.rawToken);

    const envLocked = await issueOneTimeSetupToken(repo, {
      hasEnvExternalSecrets: true,
      now,
    });
    expect(envLocked).toEqual({ status: "env_configured" });
  });

  it("rejects missing, invalid, and expired setup tokens before completing setup", async () => {
    const bootstrapEnv = makeBootstrapEnv();
    const { repo } = createMockSystemConfigRepo();
    const now = new Date("2026-12-17T10:00:00Z");

    const validInput = {
      setupToken: "missing_token_right_now_123456",
      lineLoginChannelId: "2000123456",
      lineLoginChannelSecret: "line_login_secret_value_abc",
      superAdminLineUserId: OWNER_LINE_ID,
      geminiApiKey: "test_paid_tier_gemini_key_setup",
      budgetSoftLimitThb: 1200,
      budgetHardLimitThb: 2000,
    };

    await expect(
      completeInitialSetup(repo, {
        input: validInput,
        env: bootstrapEnv,
        ipAddress: "127.0.0.1",
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "SETUP_TOKEN_NOT_ISSUED",
    });

    const issued = await issueOneTimeSetupToken(repo, {
      hasEnvExternalSecrets: false,
      now,
    });
    if (issued.status !== "issued") {
      throw new Error("Expected issued token");
    }

    await expect(
      completeInitialSetup(repo, {
        input: { ...validInput, setupToken: "wrong_setup_token_value_12345" },
        env: bootstrapEnv,
        ipAddress: "127.0.0.1",
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "SETUP_TOKEN_INVALID",
    });

    const afterExpiry = new Date(now.getTime() + SETUP_TOKEN_TTL_MS + 1000);
    await expect(
      completeInitialSetup(repo, {
        input: { ...validInput, setupToken: issued.rawToken },
        env: bootstrapEnv,
        ipAddress: "127.0.0.1",
        now: afterExpiry,
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "SETUP_TOKEN_EXPIRED",
    });
  });

  it("encrypts secrets, clears setup token, locks permanently, bootstraps SUPER_ADMIN, and prevents replay", async () => {
    const bootstrapEnv = makeBootstrapEnv();
    const { repo, getRecord, audits, users } = createMockSystemConfigRepo();
    const now = new Date("2026-12-17T10:00:00Z");

    const issued = await issueOneTimeSetupToken(repo, {
      hasEnvExternalSecrets: false,
      now,
    });
    if (issued.status !== "issued") {
      throw new Error("Expected issued token");
    }

    const lineSecret = "line_login_secret_value_abc";
    const geminiKey = "test_paid_tier_gemini_key_setup";
    const view = await completeInitialSetup(repo, {
      input: {
        setupToken: issued.rawToken,
        lineLoginChannelId: "2000123456",
        lineLoginChannelSecret: lineSecret,
        superAdminLineUserId: OWNER_LINE_ID,
        geminiApiKey: geminiKey,
        budgetSoftLimitThb: 1400,
        budgetHardLimitThb: 2500,
      },
      env: bootstrapEnv,
      ipAddress: "203.0.113.10",
      now: new Date(now.getTime() + 5000),
    });

    expect(view.source).toBe("database");
    expect(view.lineLoginChannelId).toBe("2000123456");
    expect(view.maskedLineLoginSecret).not.toContain(lineSecret);
    expect(view.maskedGeminiApiKey).not.toContain(geminiKey);
    expect(view.budgetSoftLimitThb).toBe(1400);
    expect(view.budgetHardLimitThb).toBe(2500);

    const stored = getRecord();
    expect(stored?.setupTokenHash).toBeNull();
    expect(stored?.setupTokenExpiresAt).toBeNull();
    expect(stored?.setupCompletedAt).not.toBeNull();
    expect(stored?.encryptedLineLoginSecret).not.toBe(lineSecret);
    expect(stored?.encryptedGeminiApiKey).not.toBe(geminiKey);
    expect(decryptSecret(stored?.encryptedLineLoginSecret ?? "", ENC_KEY)).toBe(lineSecret);
    expect(decryptSecret(stored?.encryptedGeminiApiKey ?? "", ENC_KEY)).toBe(geminiKey);

    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      lineUserId: OWNER_LINE_ID,
      role: "SUPER_ADMIN",
      status: "ACTIVE",
    });

    expect(audits).toHaveLength(1);
    const serializedAudit = JSON.stringify(audits[0]);
    expect(serializedAudit).not.toContain(lineSecret);
    expect(serializedAudit).not.toContain(geminiKey);
    expect(serializedAudit).not.toContain(issued.rawToken);

    // Second attempt and token re-issuance must be locked out forever.
    await expect(
      completeInitialSetup(repo, {
        input: {
          setupToken: issued.rawToken,
          lineLoginChannelId: "2000123456",
          lineLoginChannelSecret: lineSecret,
          superAdminLineUserId: OTHER_LINE_ID,
          geminiApiKey: geminiKey,
          budgetSoftLimitThb: 1200,
          budgetHardLimitThb: 2000,
        },
        env: bootstrapEnv,
        ipAddress: "203.0.113.10",
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "SETUP_ALREADY_COMPLETED",
    });

    await expect(
      issueOneTimeSetupToken(repo, { hasEnvExternalSecrets: false }),
    ).resolves.toEqual({ status: "already_completed" });
  });

  it("blocks concurrent setup race conditions and blocks setup when env secrets are present", async () => {
    const now = new Date("2026-12-17T10:00:00Z");
    const rawToken = "concurrent_token_value_1234567890";
    const { repo: raceRepo } = createMockSystemConfigRepo({
      initialRecord: {
        id: SYSTEM_CONFIG_ID,
        lineLoginChannelId: null,
        encryptedLineLoginSecret: null,
        superAdminLineUserId: null,
        encryptedGeminiApiKey: null,
        budgetSoftLimitThb: 1200,
        budgetHardLimitThb: 2000,
        setupTokenHash: sha256Hex(rawToken),
        setupTokenExpiresAt: new Date(now.getTime() + 60_000),
        setupCompletedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      simulateAtomicRace: true,
    });

    await expect(
      completeInitialSetup(raceRepo, {
        input: {
          setupToken: rawToken,
          lineLoginChannelId: "2000123456",
          lineLoginChannelSecret: "line_login_secret_value_abc",
          superAdminLineUserId: OWNER_LINE_ID,
          geminiApiKey: "test_paid_tier_gemini_key_setup",
          budgetSoftLimitThb: 1200,
          budgetHardLimitThb: 2000,
        },
        env: makeBootstrapEnv(),
        ipAddress: null,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "SETUP_ALREADY_COMPLETED",
    });

    const { repo: envRepo } = createMockSystemConfigRepo();
    await expect(
      completeInitialSetup(envRepo, {
        input: {
          setupToken: rawToken,
          lineLoginChannelId: "2000123456",
          lineLoginChannelSecret: "line_login_secret_value_abc",
          superAdminLineUserId: OWNER_LINE_ID,
          geminiApiKey: "test_paid_tier_gemini_key_setup",
          budgetSoftLimitThb: 1200,
          budgetHardLimitThb: 2000,
        },
        env: makeFullEnv(),
        ipAddress: null,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "SETUP_ALREADY_COMPLETED",
    });
  });

  it("validates setup and settings schemas (LINE User ID prefix and budget range)", () => {
    const badLineId = initialSetupSchema.safeParse({
      setupToken: "token_value_1234567890",
      lineLoginChannelId: "2000123456",
      lineLoginChannelSecret: "secret_value_1234",
      superAdminLineUserId: "invalid_not_starting_with_U",
      geminiApiKey: "test_paid_tier_gemini_key_setup",
    });
    expect(badLineId.success).toBe(false);

    const invertedBudget = initialSetupSchema.safeParse({
      setupToken: "token_value_1234567890",
      lineLoginChannelId: "2000123456",
      lineLoginChannelSecret: "secret_value_1234",
      superAdminLineUserId: OWNER_LINE_ID,
      geminiApiKey: "test_paid_tier_gemini_key_setup",
      budgetSoftLimitThb: 3000,
      budgetHardLimitThb: 1500,
    });
    expect(invertedBudget.success).toBe(false);

    const validUpdate = updateSystemSettingsSchema.safeParse({
      geminiApiKey: "new_test_paid_tier_gemini_key",
      budgetSoftLimitThb: 1800,
    });
    expect(validUpdate.success).toBe(true);
  });

  it("loads runtime config from DB first, falls back to env, and fails closed when unconfigured", async () => {
    const bootstrapEnv = makeBootstrapEnv();
    const fullEnv = makeFullEnv();

    const { repo: emptyRepo } = createMockSystemConfigRepo();
    await expect(loadRuntimeSystemConfig(emptyRepo, bootstrapEnv)).rejects.toMatchObject({
      statusCode: 503,
      code: "SYSTEM_NOT_CONFIGURED",
    });
    expect(emptyRepo).toBeDefined();
    expect(await loadBudgetLimits(emptyRepo, bootstrapEnv)).toEqual({
      softLimitThb: 1200,
      hardLimitThb: 2000,
    });

    const envRuntime = await loadRuntimeSystemConfig(emptyRepo, fullEnv);
    expect(envRuntime.source).toBe("env");
    expect(envRuntime.geminiApiKey).toBe("test_env_paid_tier_gemini_placeholder");
    expect(await loadBudgetLimits(emptyRepo, fullEnv)).toEqual({
      softLimitThb: 1500,
      hardLimitThb: 2500,
    });

    // When DB is configured, DB values override env fallback.
    const now = new Date("2026-12-17T10:00:00Z");
    const issued = await issueOneTimeSetupToken(emptyRepo, {
      hasEnvExternalSecrets: false,
      now,
    });
    if (issued.status !== "issued") {
      throw new Error("Expected token");
    }
    await completeInitialSetup(emptyRepo, {
      input: {
        setupToken: issued.rawToken,
        lineLoginChannelId: "2000999999",
        lineLoginChannelSecret: "db_line_login_secret_value",
        superAdminLineUserId: OTHER_LINE_ID,
        geminiApiKey: "db_paid_tier_gemini_key_value",
        budgetSoftLimitThb: 1800,
        budgetHardLimitThb: 3000,
      },
      env: bootstrapEnv,
      ipAddress: null,
      now,
    });

    const dbRuntime = await loadRuntimeSystemConfig(emptyRepo, fullEnv);
    expect(dbRuntime).toEqual({
      source: "database",
      lineLoginChannelId: "2000999999",
      lineLoginChannelSecret: "db_line_login_secret_value",
      superAdminLineUserId: OTHER_LINE_ID,
      geminiApiKey: "db_paid_tier_gemini_key_value",
      budgetSoftLimitThb: 1800,
      budgetHardLimitThb: 3000,
    });
    expect(await loadBudgetLimits(emptyRepo, fullEnv)).toEqual({
      softLimitThb: 1800,
      hardLimitThb: 3000,
    });
  });

  it("enforces SUPER_ADMIN RBAC on settings view/updates and allows partial secret rotation", async () => {
    const bootstrapEnv = makeBootstrapEnv();
    const { repo, getRecord, audits } = createMockSystemConfigRepo();
    const now = new Date("2026-12-17T10:00:00Z");

    const issued = await issueOneTimeSetupToken(repo, {
      hasEnvExternalSecrets: false,
      now,
    });
    if (issued.status !== "issued") {
      throw new Error("Expected token");
    }
    await completeInitialSetup(repo, {
      input: {
        setupToken: issued.rawToken,
        lineLoginChannelId: "2000123456",
        lineLoginChannelSecret: "initial_line_secret_1234",
        superAdminLineUserId: OWNER_LINE_ID,
        geminiApiKey: "initial_gemini_key_123456",
        budgetSoftLimitThb: 1200,
        budgetHardLimitThb: 2000,
      },
      env: bootstrapEnv,
      ipAddress: null,
      now,
    });

    await expect(
      updateSystemSettingsAdmin(repo, {
        actor: NORMAL_USER_ACTOR,
        env: bootstrapEnv,
        input: { budgetSoftLimitThb: 1500 },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      updateSystemSettingsAdmin(repo, {
        actor: REGULAR_ADMIN_ACTOR,
        env: bootstrapEnv,
        input: { geminiApiKey: "attacker_key_attempt_12345" },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      updateSystemSettingsAdmin(repo, {
        actor: PENDING_SUPER_ACTOR,
        env: bootstrapEnv,
        input: { budgetSoftLimitThb: 1500 },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // Reject partial budget update where new soft limit exceeds existing hard limit.
    await expect(
      updateSystemSettingsAdmin(repo, {
        actor: SUPER_ADMIN_ACTOR,
        env: bootstrapEnv,
        input: { budgetSoftLimitThb: 2500 },
      }),
    ).rejects.toBeInstanceOf(SystemConfigError);

    // Rotate only Gemini key & soft budget; LINE Login secret must stay intact.
    const updatedView = await updateSystemSettingsAdmin(repo, {
      actor: SUPER_ADMIN_ACTOR,
      env: bootstrapEnv,
      input: {
        geminiApiKey: "rotated_gemini_key_987654",
        budgetSoftLimitThb: 1600,
      },
      ipAddress: "198.51.100.7",
    });

    expect(updatedView.maskedGeminiApiKey).not.toContain("rotated_gemini_key");
    expect(updatedView.maskedGeminiApiKey).toContain("987654".slice(-4));
    expect(updatedView.budgetSoftLimitThb).toBe(1600);
    expect(updatedView.budgetHardLimitThb).toBe(2000);

    const dbRecord = getRecord();
    expect(decryptSecret(dbRecord?.encryptedLineLoginSecret ?? "", ENC_KEY)).toBe(
      "initial_line_secret_1234",
    );
    expect(decryptSecret(dbRecord?.encryptedGeminiApiKey ?? "", ENC_KEY)).toBe(
      "rotated_gemini_key_987654",
    );
    expect(audits).toHaveLength(2);
    expect(JSON.stringify(audits[1])).not.toContain("rotated_gemini_key_987654");
    expect(JSON.stringify(audits[1])).not.toContain("initial_line_secret_1234");
  });

  it("transitions env-configured installation into encrypted DB settings on first admin update", async () => {
    const fullEnv = makeFullEnv();
    const { repo, getRecord } = createMockSystemConfigRepo();

    const initialView = await getMaskedSystemSettings(repo, fullEnv);
    expect(initialView.source).toBe("env");
    expect(initialView.lineLoginChannelId).toBe("2000000001");

    const updatedView = await updateSystemSettingsAdmin(repo, {
      actor: SUPER_ADMIN_ACTOR,
      env: fullEnv,
      input: { budgetHardLimitThb: 3500 },
    });
    expect(updatedView.source).toBe("database");
    expect(updatedView.budgetHardLimitThb).toBe(3500);

    const saved = getRecord();
    expect(decryptSecret(saved?.encryptedLineLoginSecret ?? "", ENC_KEY)).toBe(
      "env_line_login_secret_value_1234",
    );
    expect(decryptSecret(saved?.encryptedGeminiApiKey ?? "", ENC_KEY)).toBe(
      "test_env_paid_tier_gemini_placeholder",
    );
  });
});
