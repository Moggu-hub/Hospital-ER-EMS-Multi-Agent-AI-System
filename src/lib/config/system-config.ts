// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { writeAuditLog, type AuditWriter } from "@/lib/audit";
import { hasCompleteEnvExternalSecrets, type AppEnv } from "@/lib/env";
import { resolveSetupPageUrl } from "@/lib/http/origin";
import { assertSuperAdmin, type AuthenticatedActor } from "@/lib/rbac";
import {
  decryptSecret,
  encryptSecret,
  generateRandomToken,
  maskSecret,
  sha256Hex,
  timingSafeEqualString,
} from "@/lib/security/crypto";
import type {
  InitialSetupInput,
  UpdateSystemSettingsInput,
} from "@/lib/validation/system-config";

export const SYSTEM_CONFIG_ID = "default";
export const SETUP_TOKEN_TTL_MS = 60 * 60 * 1000;

export class SystemConfigError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface SystemConfigRecord {
  id: string;
  lineLoginChannelId: string | null;
  encryptedLineLoginSecret: string | null;
  superAdminLineUserId: string | null;
  encryptedGeminiApiKey: string | null;
  budgetSoftLimitThb: number;
  budgetHardLimitThb: number;
  setupTokenHash: string | null;
  setupTokenExpiresAt: Date | null;
  setupCompletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RuntimeSystemConfig {
  source: "database" | "env";
  lineLoginChannelId: string;
  lineLoginChannelSecret: string;
  superAdminLineUserId: string;
  geminiApiKey: string;
  budgetSoftLimitThb: number;
  budgetHardLimitThb: number;
}

export interface MaskedSystemSettingsView {
  source: "database" | "env";
  lineLoginChannelId: string;
  maskedLineLoginSecret: string;
  superAdminLineUserId: string;
  maskedGeminiApiKey: string;
  budgetSoftLimitThb: number;
  budgetHardLimitThb: number;
  setupCompletedAt: string | null;
  updatedAt: string | null;
}

export interface SetupState {
  setupCompleted: boolean;
  source: "database" | "env" | "unconfigured";
  hasActiveSetupToken: boolean;
}

export interface SystemConfigRepository {
  findConfig(): Promise<SystemConfigRecord | null>;
  issueSetupTokenHash(params: {
    tokenHash: string;
    expiresAt: Date;
    now: Date;
  }): Promise<"issued" | "already_completed">;
  completeSetupAtomically(params: {
    expectedTokenHash: string;
    lineLoginChannelId: string;
    encryptedLineLoginSecret: string;
    superAdminLineUserId: string;
    encryptedGeminiApiKey: string;
    budgetSoftLimitThb: number;
    budgetHardLimitThb: number;
    now: Date;
    writeAudit: (
      writer: AuditWriter,
      actorUserId: string,
      created: SystemConfigRecord,
    ) => Promise<void>;
  }): Promise<
    | { status: "completed"; record: SystemConfigRecord }
    | { status: "already_completed" }
    | { status: "invalid_or_expired_token" }
  >;
  updateSettingsWithAudit(params: {
    lineLoginChannelId: string;
    encryptedLineLoginSecret: string;
    superAdminLineUserId: string;
    encryptedGeminiApiKey: string;
    budgetSoftLimitThb: number;
    budgetHardLimitThb: number;
    now: Date;
    writeAudit: (
      writer: AuditWriter,
      before: SystemConfigRecord | null,
      after: SystemConfigRecord,
    ) => Promise<void>;
  }): Promise<SystemConfigRecord>;
}

function isDatabaseConfigured(
  record: SystemConfigRecord | null,
): record is SystemConfigRecord & {
  lineLoginChannelId: string;
  encryptedLineLoginSecret: string;
  superAdminLineUserId: string;
  encryptedGeminiApiKey: string;
  setupCompletedAt: Date;
} {
  return Boolean(
    record?.setupCompletedAt &&
      record.lineLoginChannelId &&
      record.encryptedLineLoginSecret &&
      record.superAdminLineUserId &&
      record.encryptedGeminiApiKey,
  );
}

export function resolveSetupState(
  record: SystemConfigRecord | null,
  env: AppEnv,
  now = new Date(),
): SetupState {
  if (record?.setupCompletedAt) {
    return {
      setupCompleted: true,
      source: "database",
      hasActiveSetupToken: false,
    };
  }
  if (hasCompleteEnvExternalSecrets(env)) {
    return {
      setupCompleted: true,
      source: "env",
      hasActiveSetupToken: false,
    };
  }
  const hasActiveSetupToken = Boolean(
    record?.setupTokenHash &&
      record.setupTokenExpiresAt &&
      record.setupTokenExpiresAt.getTime() > now.getTime(),
  );
  return {
    setupCompleted: false,
    source: "unconfigured",
    hasActiveSetupToken,
  };
}

function extractDatabaseRuntime(
  record: SystemConfigRecord,
  env: AppEnv,
): RuntimeSystemConfig | null {
  if (!isDatabaseConfigured(record)) {
    return null;
  }
  return {
    source: "database",
    lineLoginChannelId: record.lineLoginChannelId,
    lineLoginChannelSecret: decryptSecret(
      record.encryptedLineLoginSecret,
      env.APP_ENCRYPTION_KEY,
    ),
    superAdminLineUserId: record.superAdminLineUserId,
    geminiApiKey: decryptSecret(
      record.encryptedGeminiApiKey,
      env.APP_ENCRYPTION_KEY,
    ),
    budgetSoftLimitThb: record.budgetSoftLimitThb,
    budgetHardLimitThb: record.budgetHardLimitThb,
  };
}

function extractEnvRuntime(env: AppEnv): RuntimeSystemConfig | null {
  if (!hasCompleteEnvExternalSecrets(env)) {
    return null;
  }
  return {
    source: "env",
    lineLoginChannelId: env.LINE_LOGIN_CHANNEL_ID ?? "",
    lineLoginChannelSecret: env.LINE_LOGIN_CHANNEL_SECRET ?? "",
    superAdminLineUserId: env.SUPER_ADMIN_LINE_USER_ID ?? "",
    geminiApiKey: env.GEMINI_API_KEY ?? "",
    budgetSoftLimitThb: env.BUDGET_SOFT_LIMIT_THB,
    budgetHardLimitThb: env.BUDGET_HARD_LIMIT_THB,
  };
}

export function toMaskedSystemSettingsView(
  record: SystemConfigRecord | null,
  env: AppEnv,
): MaskedSystemSettingsView {
  if (record && isDatabaseConfigured(record)) {
    const runtime = extractDatabaseRuntime(record, env);
    if (runtime) {
      return {
        source: "database",
        lineLoginChannelId: runtime.lineLoginChannelId,
        maskedLineLoginSecret: maskSecret(runtime.lineLoginChannelSecret),
        superAdminLineUserId: runtime.superAdminLineUserId,
        maskedGeminiApiKey: maskSecret(runtime.geminiApiKey),
        budgetSoftLimitThb: runtime.budgetSoftLimitThb,
        budgetHardLimitThb: runtime.budgetHardLimitThb,
        setupCompletedAt: record.setupCompletedAt?.toISOString() ?? null,
        updatedAt: record.updatedAt.toISOString(),
      };
    }
  }

  const envRuntime = extractEnvRuntime(env);
  if (envRuntime) {
    return {
      source: "env",
      lineLoginChannelId: envRuntime.lineLoginChannelId,
      maskedLineLoginSecret: maskSecret(envRuntime.lineLoginChannelSecret),
      superAdminLineUserId: envRuntime.superAdminLineUserId,
      maskedGeminiApiKey: maskSecret(envRuntime.geminiApiKey),
      budgetSoftLimitThb: envRuntime.budgetSoftLimitThb,
      budgetHardLimitThb: envRuntime.budgetHardLimitThb,
      setupCompletedAt: null,
      updatedAt: null,
    };
  }

  throw new SystemConfigError(
    503,
    "SYSTEM_NOT_CONFIGURED",
    "System initial setup has not been completed yet.",
  );
}

export async function loadRuntimeSystemConfig(
  repo: SystemConfigRepository,
  env: AppEnv,
): Promise<RuntimeSystemConfig> {
  const record = await repo.findConfig();
  if (record) {
    const fromDb = extractDatabaseRuntime(record, env);
    if (fromDb) {
      return fromDb;
    }
  }

  const fromEnv = extractEnvRuntime(env);
  if (fromEnv) {
    return fromEnv;
  }

  throw new SystemConfigError(
    503,
    "SYSTEM_NOT_CONFIGURED",
    "System initial setup has not been completed yet.",
  );
}

export async function loadBudgetLimits(
  repo: SystemConfigRepository,
  env: AppEnv,
): Promise<{ softLimitThb: number; hardLimitThb: number }> {
  const record = await repo.findConfig();
  if (record && isDatabaseConfigured(record)) {
    return {
      softLimitThb: record.budgetSoftLimitThb,
      hardLimitThb: record.budgetHardLimitThb,
    };
  }
  return {
    softLimitThb: env.BUDGET_SOFT_LIMIT_THB,
    hardLimitThb: env.BUDGET_HARD_LIMIT_THB,
  };
}

export async function issueOneTimeSetupToken(
  repo: SystemConfigRepository,
  options: { hasEnvExternalSecrets: boolean; now?: Date },
): Promise<
  | { status: "issued"; rawToken: string; expiresAt: Date }
  | { status: "already_completed" }
  | { status: "env_configured" }
> {
  if (options.hasEnvExternalSecrets) {
    return { status: "env_configured" };
  }

  const now = options.now ?? new Date();
  const rawToken = generateRandomToken(24);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(now.getTime() + SETUP_TOKEN_TTL_MS);
  const status = await repo.issueSetupTokenHash({ tokenHash, expiresAt, now });

  if (status === "already_completed") {
    return { status: "already_completed" };
  }
  return { status: "issued", rawToken, expiresAt };
}

function summarizeConfigForAudit(record: SystemConfigRecord) {
  return {
    lineLoginChannelId: record.lineLoginChannelId,
    superAdminLineUserId: record.superAdminLineUserId,
    budgetSoftLimitThb: record.budgetSoftLimitThb,
    budgetHardLimitThb: record.budgetHardLimitThb,
    hasEncryptedLineLoginSecret: Boolean(record.encryptedLineLoginSecret),
    hasEncryptedGeminiApiKey: Boolean(record.encryptedGeminiApiKey),
    setupCompletedAt: record.setupCompletedAt?.toISOString() ?? null,
  };
}

function assertValidSetupAttempt(
  existing: SystemConfigRecord | null,
  presentedToken: string,
  env: AppEnv,
  now: Date,
): string {
  const setupState = resolveSetupState(existing, env, now);
  if (setupState.setupCompleted) {
    throw new SystemConfigError(
      404,
      "SETUP_ALREADY_COMPLETED",
      "Initial system setup is already completed and locked.",
    );
  }
  if (!existing?.setupTokenHash || !existing.setupTokenExpiresAt) {
    throw new SystemConfigError(
      403,
      "SETUP_TOKEN_NOT_ISSUED",
      "No active setup token found. Generate one on the VPS first.",
    );
  }

  const presentedHash = sha256Hex(presentedToken);
  if (!timingSafeEqualString(presentedHash, existing.setupTokenHash)) {
    throw new SystemConfigError(
      401,
      "SETUP_TOKEN_INVALID",
      "Invalid one-time setup token.",
    );
  }
  if (existing.setupTokenExpiresAt.getTime() <= now.getTime()) {
    throw new SystemConfigError(
      401,
      "SETUP_TOKEN_EXPIRED",
      "One-time setup token has expired. Generate a new token on the VPS.",
    );
  }
  return existing.setupTokenHash;
}

export function formatOneTimeSetupBanner(
  rawToken: string,
  expiresAt: Date,
  appDomain?: string,
): string {
  return [
    "",
    "============================================================",
    "ONE-TIME WEB SETUP TOKEN ISSUED (VALID FOR 60 MINUTES)",
    `Setup URL   : ${resolveSetupPageUrl(appDomain)}`,
    `Setup Token : ${rawToken}`,
    `Expires At  : ${expiresAt.toISOString()}`,
    "============================================================",
    "",
  ].join("\n");
}

export async function completeInitialSetup(
  repo: SystemConfigRepository,
  params: {
    input: InitialSetupInput;
    env: AppEnv;
    ipAddress: string | null;
    now?: Date;
  },
): Promise<MaskedSystemSettingsView> {
  const now = params.now ?? new Date();
  const existing = await repo.findConfig();
  const expectedTokenHash = assertValidSetupAttempt(
    existing,
    params.input.setupToken,
    params.env,
    now,
  );

  const result = await repo.completeSetupAtomically({
    expectedTokenHash,
    lineLoginChannelId: params.input.lineLoginChannelId,
    encryptedLineLoginSecret: encryptSecret(
      params.input.lineLoginChannelSecret,
      params.env.APP_ENCRYPTION_KEY,
    ),
    superAdminLineUserId: params.input.superAdminLineUserId,
    encryptedGeminiApiKey: encryptSecret(
      params.input.geminiApiKey,
      params.env.APP_ENCRYPTION_KEY,
    ),
    budgetSoftLimitThb: params.input.budgetSoftLimitThb,
    budgetHardLimitThb: params.input.budgetHardLimitThb,
    now,
    writeAudit: async (writer, actorUserId, created) => {
      await writeAuditLog(writer, {
        actorUserId,
        tableName: "system_configs",
        recordId: SYSTEM_CONFIG_ID,
        action: "CREATE",
        afterJson: summarizeConfigForAudit(created),
        ipAddress: params.ipAddress,
      });
    },
  });

  if (result.status === "already_completed") {
    throw new SystemConfigError(
      404,
      "SETUP_ALREADY_COMPLETED",
      "Initial system setup is already completed and locked.",
    );
  }
  if (result.status === "invalid_or_expired_token") {
    throw new SystemConfigError(
      401,
      "SETUP_TOKEN_EXPIRED",
      "One-time setup token is invalid or expired.",
    );
  }

  return toMaskedSystemSettingsView(result.record, params.env);
}

export async function getMaskedSystemSettings(
  repo: SystemConfigRepository,
  env: AppEnv,
): Promise<MaskedSystemSettingsView> {
  const record = await repo.findConfig();
  return toMaskedSystemSettingsView(record, env);
}

export async function updateSystemSettingsAdmin(
  repo: SystemConfigRepository,
  params: {
    actor: AuthenticatedActor;
    env: AppEnv;
    input: UpdateSystemSettingsInput;
    ipAddress?: string | null;
    now?: Date;
  },
): Promise<MaskedSystemSettingsView> {
  assertSuperAdmin(params.actor);
  const current = await loadRuntimeSystemConfig(repo, params.env);
  const existingRecord = await repo.findConfig();
  const now = params.now ?? new Date();

  const nextSoftLimit =
    params.input.budgetSoftLimitThb ?? current.budgetSoftLimitThb;
  const nextHardLimit =
    params.input.budgetHardLimitThb ?? current.budgetHardLimitThb;
  if (nextHardLimit < nextSoftLimit) {
    throw new SystemConfigError(
      400,
      "INVALID_BUDGET_RANGE",
      "Hard budget limit must be greater than or equal to soft limit.",
    );
  }

  const encryptedLineLoginSecret = params.input.lineLoginChannelSecret
    ? encryptSecret(
        params.input.lineLoginChannelSecret,
        params.env.APP_ENCRYPTION_KEY,
      )
    : existingRecord?.encryptedLineLoginSecret ??
      encryptSecret(current.lineLoginChannelSecret, params.env.APP_ENCRYPTION_KEY);

  const encryptedGeminiApiKey = params.input.geminiApiKey
    ? encryptSecret(params.input.geminiApiKey, params.env.APP_ENCRYPTION_KEY)
    : existingRecord?.encryptedGeminiApiKey ??
      encryptSecret(current.geminiApiKey, params.env.APP_ENCRYPTION_KEY);

  const saved = await repo.updateSettingsWithAudit({
    lineLoginChannelId:
      params.input.lineLoginChannelId ?? current.lineLoginChannelId,
    encryptedLineLoginSecret,
    superAdminLineUserId:
      params.input.superAdminLineUserId ?? current.superAdminLineUserId,
    encryptedGeminiApiKey,
    budgetSoftLimitThb: nextSoftLimit,
    budgetHardLimitThb: nextHardLimit,
    now,
    writeAudit: async (writer, before, after) => {
      await writeAuditLog(writer, {
        actorUserId: params.actor.id,
        tableName: "system_configs",
        recordId: SYSTEM_CONFIG_ID,
        action: before ? "UPDATE" : "CREATE",
        beforeJson: before ? summarizeConfigForAudit(before) : undefined,
        afterJson: {
          ...summarizeConfigForAudit(after),
          lineLoginSecretRotated: Boolean(params.input.lineLoginChannelSecret),
          geminiApiKeyRotated: Boolean(params.input.geminiApiKey),
        },
        ipAddress: params.ipAddress ?? null,
      });
    },
  });

  return toMaskedSystemSettingsView(saved, params.env);
}
