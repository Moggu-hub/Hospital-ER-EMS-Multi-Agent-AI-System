// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  SYSTEM_CONFIG_ID,
  type SystemConfigRepository,
} from "@/lib/config/system-config";

function upsertSuperAdminUser(
  tx: Prisma.TransactionClient,
  lineUserId: string,
) {
  return tx.user.upsert({
    where: { lineUserId },
    update: { role: "SUPER_ADMIN", status: "ACTIVE" },
    create: {
      lineUserId,
      displayName: "System Super Admin",
      role: "SUPER_ADMIN",
      status: "ACTIVE",
    },
  });
}

export function createPrismaSystemConfigRepo(
  db: PrismaClient,
): SystemConfigRepository {
  return {
    findConfig() {
      return db.systemConfig.findUnique({ where: { id: SYSTEM_CONFIG_ID } });
    },
    issueSetupTokenHash({ tokenHash, expiresAt }) {
      return db.$transaction(async (tx) => {
        const existing = await tx.systemConfig.findUnique({
          where: { id: SYSTEM_CONFIG_ID },
        });
        if (existing?.setupCompletedAt) {
          return "already_completed" as const;
        }
        await tx.systemConfig.upsert({
          where: { id: SYSTEM_CONFIG_ID },
          update: {
            setupTokenHash: tokenHash,
            setupTokenExpiresAt: expiresAt,
          },
          create: {
            id: SYSTEM_CONFIG_ID,
            setupTokenHash: tokenHash,
            setupTokenExpiresAt: expiresAt,
          },
        });
        return "issued" as const;
      });
    },
    completeSetupAtomically(input) {
      return db.$transaction(async (tx) => {
        // Atomic conditional update ensures only one concurrent request can claim first-run setup.
        const updated = await tx.systemConfig.updateMany({
          where: {
            id: SYSTEM_CONFIG_ID,
            setupCompletedAt: null,
            setupTokenHash: input.expectedTokenHash,
            setupTokenExpiresAt: { gt: input.now },
          },
          data: {
            lineLoginChannelId: input.lineLoginChannelId,
            encryptedLineLoginSecret: input.encryptedLineLoginSecret,
            superAdminLineUserId: input.superAdminLineUserId,
            encryptedGeminiApiKey: input.encryptedGeminiApiKey,
            budgetSoftLimitThb: input.budgetSoftLimitThb,
            budgetHardLimitThb: input.budgetHardLimitThb,
            setupTokenHash: null,
            setupTokenExpiresAt: null,
            setupCompletedAt: input.now,
          },
        });

        if (updated.count !== 1) {
          const current = await tx.systemConfig.findUnique({
            where: { id: SYSTEM_CONFIG_ID },
            select: { setupCompletedAt: true },
          });
          return current?.setupCompletedAt
            ? ({ status: "already_completed" } as const)
            : ({ status: "invalid_or_expired_token" } as const);
        }

        const owner = await upsertSuperAdminUser(tx, input.superAdminLineUserId);
        const record = await tx.systemConfig.findUniqueOrThrow({
          where: { id: SYSTEM_CONFIG_ID },
        });
        await input.writeAudit(tx, owner.id, record);
        return { status: "completed", record } as const;
      });
    },
    updateSettingsWithAudit(input) {
      return db.$transaction(async (tx) => {
        const before = await tx.systemConfig.findUnique({
          where: { id: SYSTEM_CONFIG_ID },
        });
        const fields = {
          lineLoginChannelId: input.lineLoginChannelId,
          encryptedLineLoginSecret: input.encryptedLineLoginSecret,
          superAdminLineUserId: input.superAdminLineUserId,
          encryptedGeminiApiKey: input.encryptedGeminiApiKey,
          budgetSoftLimitThb: input.budgetSoftLimitThb,
          budgetHardLimitThb: input.budgetHardLimitThb,
          setupTokenHash: null,
          setupTokenExpiresAt: null,
        };
        const after = await tx.systemConfig.upsert({
          where: { id: SYSTEM_CONFIG_ID },
          update: {
            ...fields,
            setupCompletedAt: before?.setupCompletedAt ?? input.now,
          },
          create: {
            id: SYSTEM_CONFIG_ID,
            ...fields,
            setupCompletedAt: input.now,
          },
        });

        await upsertSuperAdminUser(tx, input.superAdminLineUserId);
        await input.writeAudit(tx, before, after);
        return after;
      });
    },
  };
}
