// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import type { PrismaClient } from "@/generated/prisma/client";
import { getMonthStartUtc } from "@/lib/ai/budget-guard";
import { toMaskedBotView } from "@/lib/admin/admin-service";
import { loadBudgetLimits } from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";

export async function loadBudgetDashboardData(db: PrismaClient = getDb()) {
  const env = getEnv();
  const monthStart = getMonthStartUtc();
  const [limits, totalAgg, byAgent, byModel, agents] = await Promise.all([
    loadBudgetLimits(createPrismaSystemConfigRepo(db), env),
    db.apiUsageLog.aggregate({
      where: { createdAt: { gte: monthStart } },
      _sum: { estimatedCostThb: true, inputTokens: true, outputTokens: true },
    }),
    db.apiUsageLog.groupBy({
      by: ["agentId"],
      where: { createdAt: { gte: monthStart } },
      _sum: { estimatedCostThb: true, inputTokens: true, outputTokens: true },
    }),
    db.apiUsageLog.groupBy({
      by: ["modelName"],
      where: { createdAt: { gte: monthStart } },
      _sum: { estimatedCostThb: true, inputTokens: true, outputTokens: true },
    }),
    db.agentConfig.findMany({ select: { id: true, name: true, slug: true } }),
  ]);

  const agentNameMap = new Map(agents.map((a) => [a.id, `${a.name} (${a.slug})`]));
  const totalSpendThb = Number(totalAgg._sum.estimatedCostThb ?? 0);

  return {
    monthStart: monthStart.toISOString(),
    totalSpendThb,
    totalInputTokens: totalAgg._sum.inputTokens ?? 0,
    totalOutputTokens: totalAgg._sum.outputTokens ?? 0,
    softLimitThb: limits.softLimitThb,
    hardLimitThb: limits.hardLimitThb,
    softAlertTriggered: totalSpendThb >= limits.softLimitThb,
    hardLimitExceeded: totalSpendThb >= limits.hardLimitThb,
    byAgent: byAgent.map((row) => ({
      agentId: row.agentId ?? "system",
      agentLabel: row.agentId ? (agentNameMap.get(row.agentId) ?? row.agentId) : "System",
      estimatedCostThb: Number(row._sum.estimatedCostThb ?? 0),
      inputTokens: row._sum.inputTokens ?? 0,
      outputTokens: row._sum.outputTokens ?? 0,
    })),
    byModel: byModel.map((row) => ({
      modelName: row.modelName,
      estimatedCostThb: Number(row._sum.estimatedCostThb ?? 0),
      inputTokens: row._sum.inputTokens ?? 0,
      outputTokens: row._sum.outputTokens ?? 0,
    })),
  };
}

export async function loadUsersPageData(db: PrismaClient = getDb()) {
  const [users, agents] = await Promise.all([
    db.user.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        agentScopes: {
          select: { agentId: true, canEditDb: true, canExportDb: true },
        },
      },
    }),
    db.agentConfig.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, slug: true, name: true },
    }),
  ]);
  return {
    users: users.map((u) => ({
      id: u.id,
      lineUserId: u.lineUserId,
      displayName: u.displayName,
      role: u.role,
      status: u.status,
      scopes: u.agentScopes,
      createdAt: u.createdAt.toISOString(),
    })),
    agents,
  };
}

export async function loadAgentsPageData(db: PrismaClient = getDb()) {
  const env = getEnv();
  const [agents, bots, groups] = await Promise.all([
    db.agentConfig.findMany({ orderBy: { createdAt: "asc" } }),
    db.lineBot.findMany({ orderBy: { createdAt: "asc" } }),
    db.lineGroup.findMany({ orderBy: [{ isActive: "asc" }, { createdAt: "desc" }] }),
  ]);

  return {
    agents: agents.map((a) => ({
      id: a.id,
      slug: a.slug,
      name: a.name,
      description: a.description,
      systemPrompt: a.systemPrompt,
      defaultModel: a.defaultModel,
      isActive: a.isActive,
      isMaster: a.isMaster,
    })),
    bots: bots.map((b) => toMaskedBotView(b, env.APP_ENCRYPTION_KEY)),
    groups: groups.map((g) => ({
      id: g.id,
      lineGroupId: g.lineGroupId,
      groupName: g.groupName,
      lineBotId: g.lineBotId,
      agentId: g.agentId,
      pdpaLane: g.pdpaLane,
      isActive: g.isActive,
    })),
  };
}

export async function loadAuditLogsData(
  params: { query?: string; tableName?: string },
  db: PrismaClient = getDb(),
) {
  const q = params.query?.trim();
  const tableName = params.tableName?.trim();
  const logs = await db.auditLog.findMany({
    where: {
      ...(tableName ? { tableName } : {}),
      ...(q
        ? {
            OR: [
              { recordId: { contains: q, mode: "insensitive" } },
              { tableName: { contains: q, mode: "insensitive" } },
              { actor: { displayName: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      actor: { select: { displayName: true, lineUserId: true } },
    },
  });

  return logs.map((entry) => ({
    id: entry.id,
    actorName: entry.actor.displayName,
    actorLineUserId: entry.actor.lineUserId,
    tableName: entry.tableName,
    recordId: entry.recordId,
    action: entry.action,
    beforeJson: entry.beforeJson,
    afterJson: entry.afterJson,
    ipAddress: entry.ipAddress,
    createdAt: entry.createdAt.toISOString(),
  }));
}
