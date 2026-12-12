// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import path from "node:path";
import type {
  PdpaLane,
  PrismaClient,
  TriageStatus,
} from "@/generated/prisma/client";
import { isNoiseLineMessage } from "@/lib/line/noise-filter";
import { verifyLineSignature } from "@/lib/line/signature";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { writeSafeStorageFile } from "@/lib/storage/fs-sink";
import {
  buildSafeUploadPath,
  MAX_MEDIA_BYTES,
  MediaStorageError,
  prepareMediaPayload,
  type SafeStoragePath,
} from "@/lib/storage/media-storage";

export interface LineBotRecord {
  id: string;
  botSlug: string;
  agentId: string;
  isActive: boolean;
  encryptedChannelSecret: string;
  encryptedAccessToken: string;
}

export interface LineGroupRecord {
  id: string;
  lineGroupId: string;
  groupName: string;
  lineBotId: string;
  agentId: string;
  pdpaLane: PdpaLane;
  isActive: boolean;
}

export interface RawMessageRecord {
  id: string;
  lineMessageId: string;
  lineGroupId: string;
  senderLineUserId: string;
  messageType: string;
  rawTextRedacted: string | null;
  isNoise: boolean;
  triageStatus: TriageStatus;
  receivedAt: Date;
}

export interface StoredFileRecord {
  id: string;
  lineMessageId: string | null;
  agentId: string;
  fileName: string;
  mimeType: string;
  storagePath: string;
  isEncryptedPhi: boolean;
  expiresAt: Date | null;
}

export interface LineWebhookRepository {
  findActiveBotBySlug(botSlug: string): Promise<LineBotRecord | null>;
  findOrCreateGroup(input: {
    lineGroupId: string;
    lineBotId: string;
    agentId: string;
  }): Promise<LineGroupRecord>;
  saveRawMessage(input: {
    lineMessageId: string;
    lineGroupId: string;
    senderLineUserId: string;
    messageType: string;
    rawTextRedacted: string | null;
    isNoise: boolean;
    triageStatus: TriageStatus;
    receivedAt: Date;
  }): Promise<RawMessageRecord>;
  saveStoredFile(input: {
    lineMessageId: string;
    agentId: string;
    fileName: string;
    mimeType: string;
    storagePath: string;
    isEncryptedPhi: boolean;
    expiresAt: Date | null;
  }): Promise<StoredFileRecord>;
}

export type LineContentFetcher = (
  messageId: string,
  channelAccessToken: string,
) => Promise<{ data: Buffer; mimeType: string }>;

export type StorageFileSink = (
  targetPath: SafeStoragePath,
  bytes: Buffer,
) => Promise<void>;

export class LineWebhookError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface LineWebhookEvent {
  type?: string;
  timestamp?: number;
  source?: {
    type?: string;
    groupId?: string;
    userId?: string;
  };
  message?: {
    id?: string;
    type?: string;
    text?: string;
    fileName?: string;
  };
}

export interface WebhookSummary {
  ignoredInactive: number;
  noiseSaved: number;
  ingestedMessages: number;
  savedFiles: number;
}

function isMediaMessageType(messageType: string): boolean {
  return messageType === "image" || messageType === "file";
}

async function persistIncomingMedia(params: {
  messageId: string;
  messageType: string;
  originalFileName?: string;
  group: LineGroupRecord;
  accessToken: string;
  encryptionKeyHex: string;
  storageRoot: string;
  now: Date;
  repo: LineWebhookRepository;
  contentFetcher: LineContentFetcher;
  fileSink: StorageFileSink;
}): Promise<void> {
  const downloaded = await params.contentFetcher(
    params.messageId,
    params.accessToken,
  );
  const prepared = prepareMediaPayload({
    rawBytes: downloaded.data,
    pdpaLane: params.group.pdpaLane,
    encryptionKeyHex: params.encryptionKeyHex,
    now: params.now,
  });
  const safePath = buildSafeUploadPath({
    storageRoot: params.storageRoot,
    agentId: params.group.agentId,
    lineMessageId: params.messageId,
    originalFileName: params.originalFileName,
    mimeType: downloaded.mimeType,
  });

  // Download and write immediately so LINE's temporary binary content URL never expires on us.
  await params.fileSink(safePath, prepared.bytesToStore);
  await params.repo.saveStoredFile({
    lineMessageId: params.messageId,
    agentId: params.group.agentId,
    fileName: path.basename(safePath),
    mimeType: downloaded.mimeType,
    storagePath: safePath,
    isEncryptedPhi: prepared.isEncryptedPhi,
    expiresAt: prepared.expiresAt,
  });
}

async function handleGroupMessageEvent(params: {
  event: LineWebhookEvent;
  bot: LineBotRecord;
  accessToken: string;
  encryptionKeyHex: string;
  storageRoot: string;
  now: Date;
  repo: LineWebhookRepository;
  contentFetcher?: LineContentFetcher;
  fileSink: StorageFileSink;
  summary: WebhookSummary;
}): Promise<void> {
  const groupId = params.event.source?.groupId;
  const msg = params.event.message;
  if (
    params.event.type !== "message" ||
    params.event.source?.type !== "group" ||
    !groupId ||
    !msg?.id ||
    !msg.type
  ) {
    return;
  }

  const group = await params.repo.findOrCreateGroup({
    lineGroupId: groupId,
    lineBotId: params.bot.id,
    agentId: params.bot.agentId,
  });

  if (!group.isActive) {
    params.summary.ignoredInactive += 1;
    return;
  }

  const noise = isNoiseLineMessage(msg.type, msg.text);
  // PDPA Lane B: encrypt raw chat text at rest until local redaction runs in doc-worker.
  const persistedText =
    msg.text && group.pdpaLane === "LANE_B_STRICT_PHI"
      ? encryptSecret(msg.text, params.encryptionKeyHex)
      : (msg.text ?? null);

  await params.repo.saveRawMessage({
    lineMessageId: msg.id,
    lineGroupId: group.id,
    senderLineUserId: params.event.source.userId ?? "unknown",
    messageType: msg.type,
    rawTextRedacted: persistedText,
    isNoise: noise,
    triageStatus: noise ? "SKIPPED" : "PENDING",
    receivedAt: new Date(params.event.timestamp ?? params.now.getTime()),
  });

  if (noise) {
    params.summary.noiseSaved += 1;
    return;
  }
  params.summary.ingestedMessages += 1;

  if (isMediaMessageType(msg.type) && params.contentFetcher) {
    await persistIncomingMedia({
      messageId: msg.id,
      messageType: msg.type,
      originalFileName: msg.fileName,
      group,
      accessToken: params.accessToken,
      encryptionKeyHex: params.encryptionKeyHex,
      storageRoot: params.storageRoot,
      now: params.now,
      repo: params.repo,
      contentFetcher: params.contentFetcher,
      fileSink: params.fileSink,
    });
    params.summary.savedFiles += 1;
  }
}

export async function processLineWebhook(params: {
  botSlug: string;
  rawBody: string;
  signatureHeader: string | null;
  encryptionKeyHex: string;
  repo: LineWebhookRepository;
  contentFetcher?: LineContentFetcher;
  fileSink?: StorageFileSink;
  storageRoot?: string;
  now?: Date;
}): Promise<WebhookSummary> {
  const bot = await params.repo.findActiveBotBySlug(params.botSlug);
  if (!bot) {
    throw new LineWebhookError(404, "BOT_NOT_FOUND", "LINE bot not found.");
  }

  const channelSecret = decryptSecret(
    bot.encryptedChannelSecret,
    params.encryptionKeyHex,
  );
  if (!verifyLineSignature(params.rawBody, params.signatureHeader, channelSecret)) {
    throw new LineWebhookError(
      401,
      "INVALID_SIGNATURE",
      "Invalid X-Line-Signature header.",
    );
  }

  let parsedBody: { events?: LineWebhookEvent[] };
  try {
    parsedBody = JSON.parse(params.rawBody) as { events?: LineWebhookEvent[] };
  } catch {
    throw new LineWebhookError(400, "INVALID_PAYLOAD", "Malformed JSON body.");
  }

  const accessToken = decryptSecret(
    bot.encryptedAccessToken,
    params.encryptionKeyHex,
  );
  const summary: WebhookSummary = {
    ignoredInactive: 0,
    noiseSaved: 0,
    ingestedMessages: 0,
    savedFiles: 0,
  };

  for (const event of parsedBody.events ?? []) {
    await handleGroupMessageEvent({
      event,
      bot,
      accessToken,
      encryptionKeyHex: params.encryptionKeyHex,
      storageRoot: params.storageRoot ?? path.resolve(process.cwd(), "storage", "uploads"),
      now: params.now ?? new Date(),
      repo: params.repo,
      contentFetcher: params.contentFetcher,
      fileSink: params.fileSink ?? writeSafeStorageFile,
      summary,
    });
  }

  return summary;
}

export async function fetchLineMessageContent(
  messageId: string,
  channelAccessToken: string,
): Promise<{ data: Buffer; mimeType: string }> {
  const response = await fetch(
    `https://api-data.line.me/v2/bot/message/${encodeURIComponent(messageId)}/content`,
    {
      headers: { authorization: `Bearer ${channelAccessToken}` },
    },
  );
  if (!response.ok) {
    throw new LineWebhookError(
      502,
      "LINE_CONTENT_FETCH_FAILED",
      "Failed to download media binary from LINE Content API.",
    );
  }
  const contentLength = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_MEDIA_BYTES) {
    throw new MediaStorageError(
      413,
      "MEDIA_TOO_LARGE",
      "LINE media content-length exceeds 20 MB limit.",
    );
  }
  const mimeType =
    response.headers.get("content-type")?.split(";")[0]?.trim() ??
    "application/octet-stream";
  const arrayBuf = await response.arrayBuffer();
  return { data: Buffer.from(arrayBuf), mimeType };
}

export function createPrismaWebhookRepo(
  db: PrismaClient,
): LineWebhookRepository {
  return {
    findActiveBotBySlug(botSlug) {
      return db.lineBot.findFirst({
        where: { botSlug, isActive: true },
      });
    },
    async findOrCreateGroup(input) {
      return db.lineGroup.upsert({
        where: { lineGroupId: input.lineGroupId },
        update: {},
        create: {
          lineGroupId: input.lineGroupId,
          groupName: `LINE Group (${input.lineGroupId.slice(-6)})`,
          lineBotId: input.lineBotId,
          agentId: input.agentId,
          pdpaLane: "LANE_A_STANDARD",
          isActive: false,
        },
      });
    },
    saveRawMessage(input) {
      return db.rawMessage.upsert({
        where: { lineMessageId: input.lineMessageId },
        update: {},
        create: input,
      });
    },
    saveStoredFile(input) {
      return db.storedFile.create({ data: input });
    },
  };
}
