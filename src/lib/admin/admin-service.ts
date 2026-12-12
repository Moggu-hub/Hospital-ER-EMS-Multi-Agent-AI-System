// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import type {
  PdpaLane,
  PrismaClient,
  UserRole,
  UserStatus,
} from "@/generated/prisma/client";
import { writeAuditLog, type AuditWriter } from "@/lib/audit";
import { assertSuperAdmin, type AuthenticatedActor } from "@/lib/rbac";
import {
  decryptSecret,
  encryptSecret,
  maskSecret,
} from "@/lib/security/crypto";
import type { z } from "zod";
import type {
  createAgentSchema,
  createBotSchema,
  updateAgentSchema,
  updateBotSchema,
  updateGroupSchema,
  updateUserAdminSchema,
} from "@/lib/validation/admin";

export class AdminOperationError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AdminUserView {
  id: string;
  lineUserId: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  scopes: Array<{ agentId: string; canEditDb: boolean; canExportDb: boolean }>;
}

export interface AdminAgentView {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  systemPrompt: string;
  defaultModel: string;
  isActive: boolean;
  isMaster: boolean;
}

export interface AdminBotRecord {
  id: string;
  botSlug: string;
  name: string;
  channelId: string;
  encryptedChannelSecret: string;
  encryptedAccessToken: string;
  agentId: string;
  isMasterBot: boolean;
  isActive: boolean;
}

export interface AdminBotView {
  id: string;
  botSlug: string;
  name: string;
  channelId: string;
  maskedChannelSecret: string;
  maskedAccessToken: string;
  agentId: string;
  isMasterBot: boolean;
  isActive: boolean;
}

export interface AdminGroupView {
  id: string;
  lineGroupId: string;
  groupName: string;
  lineBotId: string;
  agentId: string;
  pdpaLane: PdpaLane;
  isActive: boolean;
}

export interface AdminServiceRepository {
  findUserById(userId: string): Promise<AdminUserView | null>;
  updateUserWithScopes(
    userId: string,
    input: z.infer<typeof updateUserAdminSchema>,
    writeAudit: (
      writer: AuditWriter,
      before: AdminUserView,
      after: AdminUserView,
    ) => Promise<void>,
  ): Promise<AdminUserView | null>;
  createAgentWithAudit(
    input: z.infer<typeof createAgentSchema>,
    writeAudit: (writer: AuditWriter, created: AdminAgentView) => Promise<void>,
  ): Promise<AdminAgentView>;
  updateAgentWithAudit(
    agentId: string,
    input: z.infer<typeof updateAgentSchema>,
    writeAudit: (
      writer: AuditWriter,
      before: AdminAgentView,
      after: AdminAgentView,
    ) => Promise<void>,
  ): Promise<AdminAgentView | null>;
  createBotWithAudit(
    input: {
      botSlug: string;
      name: string;
      channelId: string;
      encryptedChannelSecret: string;
      encryptedAccessToken: string;
      agentId: string;
      isMasterBot: boolean;
      isActive: boolean;
    },
    writeAudit: (writer: AuditWriter, created: AdminBotRecord) => Promise<void>,
  ): Promise<AdminBotRecord>;
  updateBotWithAudit(
    botId: string,
    input: {
      name?: string;
      channelId?: string;
      encryptedChannelSecret?: string;
      encryptedAccessToken?: string;
      agentId?: string;
      isMasterBot?: boolean;
      isActive?: boolean;
    },
    writeAudit: (
      writer: AuditWriter,
      before: AdminBotRecord,
      after: AdminBotRecord,
    ) => Promise<void>,
  ): Promise<AdminBotRecord | null>;
  updateGroupWithAudit(
    groupId: string,
    input: z.infer<typeof updateGroupSchema>,
    writeAudit: (
      writer: AuditWriter,
      before: AdminGroupView,
      after: AdminGroupView,
    ) => Promise<void>,
  ): Promise<AdminGroupView | null>;
}

export function toMaskedBotView(
  bot: AdminBotRecord,
  encryptionKeyHex: string,
): AdminBotView {
  let maskedChannelSecret = "****";
  let maskedAccessToken = "****";
  try {
    maskedChannelSecret = maskSecret(
      decryptSecret(bot.encryptedChannelSecret, encryptionKeyHex),
    );
    maskedAccessToken = maskSecret(
      decryptSecret(bot.encryptedAccessToken, encryptionKeyHex),
    );
  } catch {
    // Keep fallback mask if key rotation is in progress.
  }

  return {
    id: bot.id,
    botSlug: bot.botSlug,
    name: bot.name,
    channelId: bot.channelId,
    maskedChannelSecret,
    maskedAccessToken,
    agentId: bot.agentId,
    isMasterBot: bot.isMasterBot,
    isActive: bot.isActive,
  };
}

export async function updateUserAccessAdmin(
  repo: AdminServiceRepository,
  params: {
    actor: AuthenticatedActor | null;
    targetUserId: string;
    input: z.infer<typeof updateUserAdminSchema>;
    ipAddress?: string | null;
  },
): Promise<AdminUserView> {
  const actor = assertSuperAdmin(params.actor);
  if (
    params.targetUserId === actor.id &&
    (params.input.role !== "SUPER_ADMIN" || params.input.status !== "ACTIVE")
  ) {
    throw new AdminOperationError(
      400,
      "SELF_LOCKOUT_FORBIDDEN",
      "SUPER_ADMIN cannot demote or suspend their own account.",
    );
  }

  // Enforce least privilege: standard USER accounts never keep DB edit or export flags.
  const normalizedScopes =
    params.input.role === "ADMIN_WHITELIST"
      ? params.input.scopes
      : params.input.scopes.map((scope) => ({
          agentId: scope.agentId,
          canEditDb: false,
          canExportDb: false,
        }));

  const updated = await repo.updateUserWithScopes(
    params.targetUserId,
    { ...params.input, scopes: normalizedScopes },
    async (writer, before, after) => {
      await writeAuditLog(writer, {
        actorUserId: actor.id,
        tableName: "users",
        recordId: params.targetUserId,
        action: "UPDATE",
        beforeJson: before,
        afterJson: after,
        ipAddress: params.ipAddress,
      });
    },
  );

  if (!updated) {
    throw new AdminOperationError(404, "USER_NOT_FOUND", "User not found.");
  }
  return updated;
}

export async function createAgentAdmin(
  repo: AdminServiceRepository,
  params: {
    actor: AuthenticatedActor | null;
    input: z.infer<typeof createAgentSchema>;
    ipAddress?: string | null;
  },
): Promise<AdminAgentView> {
  const actor = assertSuperAdmin(params.actor);
  return repo.createAgentWithAudit(params.input, async (writer, created) => {
    await writeAuditLog(writer, {
      actorUserId: actor.id,
      agentId: created.id,
      tableName: "agent_configs",
      recordId: created.id,
      action: "CREATE",
      afterJson: created,
      ipAddress: params.ipAddress,
    });
  });
}

export async function updateAgentAdmin(
  repo: AdminServiceRepository,
  params: {
    actor: AuthenticatedActor | null;
    agentId: string;
    input: z.infer<typeof updateAgentSchema>;
    ipAddress?: string | null;
  },
): Promise<AdminAgentView> {
  const actor = assertSuperAdmin(params.actor);
  const updated = await repo.updateAgentWithAudit(
    params.agentId,
    params.input,
    async (writer, before, after) => {
      await writeAuditLog(writer, {
        actorUserId: actor.id,
        agentId: params.agentId,
        tableName: "agent_configs",
        recordId: params.agentId,
        action: "UPDATE",
        beforeJson: before,
        afterJson: after,
        ipAddress: params.ipAddress,
      });
    },
  );

  if (!updated) {
    throw new AdminOperationError(404, "AGENT_NOT_FOUND", "Agent not found.");
  }
  return updated;
}

export async function createLineBotAdmin(
  repo: AdminServiceRepository,
  params: {
    actor: AuthenticatedActor | null;
    encryptionKeyHex: string;
    input: z.infer<typeof createBotSchema>;
    ipAddress?: string | null;
  },
): Promise<AdminBotView> {
  const actor = assertSuperAdmin(params.actor);
  const created = await repo.createBotWithAudit(
    {
      botSlug: params.input.botSlug,
      name: params.input.name,
      channelId: params.input.channelId,
      encryptedChannelSecret: encryptSecret(
        params.input.channelSecret,
        params.encryptionKeyHex,
      ),
      encryptedAccessToken: encryptSecret(
        params.input.accessToken,
        params.encryptionKeyHex,
      ),
      agentId: params.input.agentId,
      isMasterBot: params.input.isMasterBot,
      isActive: params.input.isActive,
    },
    async (writer, record) => {
      await writeAuditLog(writer, {
        actorUserId: actor.id,
        agentId: record.agentId,
        tableName: "line_bots",
        recordId: record.id,
        action: "CREATE",
        afterJson: record,
        ipAddress: params.ipAddress,
      });
    },
  );

  return toMaskedBotView(created, params.encryptionKeyHex);
}

export async function updateLineBotAdmin(
  repo: AdminServiceRepository,
  params: {
    actor: AuthenticatedActor | null;
    botId: string;
    encryptionKeyHex: string;
    input: z.infer<typeof updateBotSchema>;
    ipAddress?: string | null;
  },
): Promise<AdminBotView> {
  const actor = assertSuperAdmin(params.actor);
  const updated = await repo.updateBotWithAudit(
    params.botId,
    {
      ...(params.input.name !== undefined ? { name: params.input.name } : {}),
      ...(params.input.channelId !== undefined
        ? { channelId: params.input.channelId }
        : {}),
      ...(params.input.channelSecret !== undefined
        ? {
            encryptedChannelSecret: encryptSecret(
              params.input.channelSecret,
              params.encryptionKeyHex,
            ),
          }
        : {}),
      ...(params.input.accessToken !== undefined
        ? {
            encryptedAccessToken: encryptSecret(
              params.input.accessToken,
              params.encryptionKeyHex,
            ),
          }
        : {}),
      ...(params.input.agentId !== undefined
        ? { agentId: params.input.agentId }
        : {}),
      ...(params.input.isMasterBot !== undefined
        ? { isMasterBot: params.input.isMasterBot }
        : {}),
      ...(params.input.isActive !== undefined
        ? { isActive: params.input.isActive }
        : {}),
    },
    async (writer, before, after) => {
      await writeAuditLog(writer, {
        actorUserId: actor.id,
        agentId: after.agentId,
        tableName: "line_bots",
        recordId: params.botId,
        action: "UPDATE",
        beforeJson: before,
        afterJson: after,
        ipAddress: params.ipAddress,
      });
    },
  );

  if (!updated) {
    throw new AdminOperationError(404, "BOT_NOT_FOUND", "LINE bot not found.");
  }
  return toMaskedBotView(updated, params.encryptionKeyHex);
}

export async function updateLineGroupAdmin(
  repo: AdminServiceRepository,
  params: {
    actor: AuthenticatedActor | null;
    groupId: string;
    input: z.infer<typeof updateGroupSchema>;
    ipAddress?: string | null;
  },
): Promise<AdminGroupView> {
  const actor = assertSuperAdmin(params.actor);
  const updated = await repo.updateGroupWithAudit(
    params.groupId,
    params.input,
    async (writer, before, after) => {
      await writeAuditLog(writer, {
        actorUserId: actor.id,
        agentId: after.agentId,
        tableName: "line_groups",
        recordId: params.groupId,
        action: "UPDATE",
        beforeJson: before,
        afterJson: after,
        ipAddress: params.ipAddress,
      });
    },
  );

  if (!updated) {
    throw new AdminOperationError(404, "GROUP_NOT_FOUND", "LINE group not found.");
  }
  return updated;
}

type UserWithScopesRow = {
  id: string;
  lineUserId: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  agentScopes: Array<{ agentId: string; canEditDb: boolean; canExportDb: boolean }>;
};

function toAdminUserView(user: UserWithScopesRow): AdminUserView {
  return {
    id: user.id,
    lineUserId: user.lineUserId,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    scopes: user.agentScopes,
  };
}

const SCOPE_SELECT = {
  agentScopes: {
    select: { agentId: true, canEditDb: true, canExportDb: true },
  },
} as const;

export function createPrismaAdminRepo(db: PrismaClient): AdminServiceRepository {
  return {
    async findUserById(userId) {
      const user = await db.user.findUnique({
        where: { id: userId },
        include: SCOPE_SELECT,
      });
      return user ? toAdminUserView(user) : null;
    },
    updateUserWithScopes(userId, input, writeAudit) {
      return db.$transaction(async (tx) => {
        const beforeUser = await tx.user.findUnique({
          where: { id: userId },
          include: SCOPE_SELECT,
        });
        if (!beforeUser) {
          return null;
        }
        await tx.user.update({
          where: { id: userId },
          data: { role: input.role, status: input.status },
        });
        await tx.userAgentScope.deleteMany({ where: { userId } });
        if (input.scopes.length > 0) {
          await tx.userAgentScope.createMany({
            data: input.scopes.map((scope) => ({
              userId,
              agentId: scope.agentId,
              canEditDb: scope.canEditDb,
              canExportDb: scope.canExportDb,
            })),
          });
        }
        const afterUser = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          include: SCOPE_SELECT,
        });
        const afterView = toAdminUserView(afterUser);
        await writeAudit(tx, toAdminUserView(beforeUser), afterView);
        return afterView;
      });
    },
    createAgentWithAudit(input, writeAudit) {
      return db.$transaction(async (tx) => {
        const created = await tx.agentConfig.create({
          data: {
            slug: input.slug,
            name: input.name,
            description: input.description ?? null,
            systemPrompt: input.systemPrompt,
            defaultModel: input.defaultModel,
            isActive: input.isActive,
            isMaster: input.isMaster,
          },
        });
        await writeAudit(tx, created);
        return created;
      });
    },
    updateAgentWithAudit(agentId, input, writeAudit) {
      return db.$transaction(async (tx) => {
        const before = await tx.agentConfig.findUnique({ where: { id: agentId } });
        if (!before) {
          return null;
        }
        const after = await tx.agentConfig.update({
          where: { id: agentId },
          data: input,
        });
        await writeAudit(tx, before, after);
        return after;
      });
    },
    createBotWithAudit(input, writeAudit) {
      return db.$transaction(async (tx) => {
        const created = await tx.lineBot.create({ data: input });
        await writeAudit(tx, created);
        return created;
      });
    },
    updateBotWithAudit(botId, input, writeAudit) {
      return db.$transaction(async (tx) => {
        const before = await tx.lineBot.findUnique({ where: { id: botId } });
        if (!before) {
          return null;
        }
        const after = await tx.lineBot.update({
          where: { id: botId },
          data: input,
        });
        await writeAudit(tx, before, after);
        return after;
      });
    },
    updateGroupWithAudit(groupId, input, writeAudit) {
      return db.$transaction(async (tx) => {
        const before = await tx.lineGroup.findUnique({ where: { id: groupId } });
        if (!before) {
          return null;
        }
        const after = await tx.lineGroup.update({
          where: { id: groupId },
          data: input,
        });
        await writeAudit(tx, before, after);
        return after;
      });
    },
  };
}
