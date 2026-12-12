// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { generateRandomToken, sha256Hex } from "@/lib/security/crypto";
import type { PrismaClient } from "@/generated/prisma/client";

const EXPORT_TTL_MS = 15 * 60 * 1000;

export interface ExportTokenRecord {
  id: string;
  tokenHash: string;
  requestedByUserId: string;
  agentId: string;
  targetTable: string;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface ExportTokenRepository {
  create(input: {
    tokenHash: string;
    requestedByUserId: string;
    agentId: string;
    targetTable: string;
    expiresAt: Date;
  }): Promise<ExportTokenRecord>;
  findByHash(tokenHash: string): Promise<ExportTokenRecord | null>;
  markUsedIfUnused(id: string, now: Date): Promise<boolean>;
}

export type ExportTokenErrorCode =
  | "TOKEN_INVALID"
  | "TOKEN_NOT_FOUND"
  | "TOKEN_USER_MISMATCH"
  | "TOKEN_EXPIRED"
  | "TOKEN_ALREADY_USED";

export class ExportTokenError extends Error {
  readonly statusCode: number;
  readonly code: ExportTokenErrorCode;

  constructor(statusCode: number, code: ExportTokenErrorCode, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function issueExportToken(
  repo: ExportTokenRepository,
  params: {
    requestedByUserId: string;
    agentId: string;
    targetTable: string;
    now?: Date;
  },
): Promise<{ rawToken: string; record: ExportTokenRecord }> {
  const now = params.now ?? new Date();
  const rawToken = generateRandomToken(32);
  // Store only SHA-256 digest in PostgreSQL so a DB leak never exposes active export URLs.
  const digest = sha256Hex(rawToken);
  const expiresAt = new Date(now.getTime() + EXPORT_TTL_MS);

  const record = await repo.create({
    tokenHash: digest,
    requestedByUserId: params.requestedByUserId,
    agentId: params.agentId,
    targetTable: params.targetTable,
    expiresAt,
  });

  return { rawToken, record };
}

export async function consumeExportToken(
  repo: ExportTokenRepository,
  params: {
    rawToken: string;
    actingUserId: string;
    now?: Date;
  },
): Promise<ExportTokenRecord> {
  if (!params.rawToken) {
    throw new ExportTokenError(400, "TOKEN_INVALID", "Export token is required.");
  }

  const now = params.now ?? new Date();
  const digest = sha256Hex(params.rawToken);
  const record = await repo.findByHash(digest);

  if (!record) {
    throw new ExportTokenError(404, "TOKEN_NOT_FOUND", "Export token not found.");
  }
  if (record.requestedByUserId !== params.actingUserId) {
    throw new ExportTokenError(
      403,
      "TOKEN_USER_MISMATCH",
      "Export token belongs to a different user session.",
    );
  }
  if (record.usedAt !== null) {
    throw new ExportTokenError(
      410,
      "TOKEN_ALREADY_USED",
      "Export token has already been used.",
    );
  }
  if (record.expiresAt.getTime() < now.getTime()) {
    throw new ExportTokenError(410, "TOKEN_EXPIRED", "Export token has expired.");
  }

  const claimed = await repo.markUsedIfUnused(record.id, now);
  if (!claimed) {
    throw new ExportTokenError(
      410,
      "TOKEN_ALREADY_USED",
      "Export token has already been used.",
    );
  }

  return { ...record, usedAt: now };
}

export function createPrismaExportTokenRepo(
  db: PrismaClient,
): ExportTokenRepository {
  return {
    create(input) {
      return db.exportToken.create({ data: input });
    },
    findByHash(tokenHash) {
      return db.exportToken.findUnique({ where: { tokenHash } });
    },
    async markUsedIfUnused(id, now) {
      const updated = await db.exportToken.updateMany({
        where: { id, usedAt: null },
        data: { usedAt: now },
      });
      return updated.count === 1;
    },
  };
}
