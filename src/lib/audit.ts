// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import type { Prisma } from "@/generated/prisma/client";

export type AuditActionType = "CREATE" | "UPDATE" | "DELETE" | "EXPORT";

export type AuditLogRecordInput = Prisma.AuditLogUncheckedCreateInput;

export interface AuditWriter {
  auditLog: {
    create(args: { data: AuditLogRecordInput }): Promise<unknown>;
  };
}

export interface WriteAuditParams {
  actorUserId: string;
  agentId?: string | null;
  tableName: string;
  recordId: string;
  action: AuditActionType;
  beforeJson?: unknown;
  afterJson?: unknown;
  ipAddress?: string | null;
}

const SENSITIVE_KEY_NAMES = new Set([
  "encryptedchannelsecret",
  "encryptedaccesstoken",
  "encryptedlineloginsecret",
  "encryptedgeminiapikey",
  "channelsecret",
  "accesstoken",
  "lineloginchannelsecret",
  "geminiapikey",
  "sessionsecret",
  "password",
  "apikey",
  "appencryptionkey",
  "rawtoken",
  "setuptoken",
  "setuptokenhash",
]);

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_NAMES.has(key.toLowerCase());
}

function sanitizeAuditValue(value: unknown, depth = 0): Prisma.InputJsonValue {
  if (depth > 8 || value === null || value === undefined) {
    return null as unknown as Prisma.InputJsonValue;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).map(
      ([entryKey, entryVal]) => [
        entryKey,
        isSensitiveKey(entryKey)
          ? "[REDACTED]"
          : sanitizeAuditValue(entryVal, depth + 1),
      ],
    );
    return Object.fromEntries(entries) as Prisma.InputJsonObject;
  }
  return String(value);
}

function toOptionalJsonField(
  value: unknown,
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  return sanitizeAuditValue(value);
}

export async function writeAuditLog(
  writer: AuditWriter,
  params: WriteAuditParams,
): Promise<void> {
  const beforeSanitized = toOptionalJsonField(params.beforeJson);
  const afterSanitized = toOptionalJsonField(params.afterJson);

  await writer.auditLog.create({
    data: {
      actorUserId: params.actorUserId,
      agentId: params.agentId ?? null,
      tableName: params.tableName,
      recordId: params.recordId,
      action: params.action,
      ...(beforeSanitized !== undefined ? { beforeJson: beforeSanitized } : {}),
      ...(afterSanitized !== undefined ? { afterJson: afterSanitized } : {}),
      ipAddress: params.ipAddress ?? null,
    },
  });
}
