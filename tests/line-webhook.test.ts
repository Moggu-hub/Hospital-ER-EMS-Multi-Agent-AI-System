import { createHmac } from "node:crypto";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { decryptBuffer, decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { isNoiseLineMessage } from "@/lib/line/noise-filter";
import {
  processLineWebhook,
  type LineBotRecord,
  type LineGroupRecord,
  type LineWebhookRepository,
  type RawMessageRecord,
  type StoredFileRecord,
} from "@/lib/line/webhook-service";
import { buildSafeUploadPath } from "@/lib/storage/media-storage";

const ENC_KEY = "0123456789abcdef".repeat(4);
const CHANNEL_SECRET = "line_channel_secret_test_1234567890";
const ACCESS_TOKEN = "line_channel_access_token_test_1234567890";

function signBody(rawBody: string, channelSecret = CHANNEL_SECRET): string {
  return createHmac("sha256", channelSecret)
    .update(rawBody, "utf8")
    .digest("base64");
}

function createInMemoryWebhookRepo(options?: {
  groups?: LineGroupRecord[];
}): {
  repo: LineWebhookRepository;
  groups: LineGroupRecord[];
  messages: RawMessageRecord[];
  files: StoredFileRecord[];
} {
  const bot: LineBotRecord = {
    id: "bot_ems",
    botSlug: "ems-main",
    agentId: "agent_ems",
    isActive: true,
    encryptedChannelSecret: encryptSecret(CHANNEL_SECRET, ENC_KEY),
    encryptedAccessToken: encryptSecret(ACCESS_TOKEN, ENC_KEY),
  };
  const groups: LineGroupRecord[] = [...(options?.groups ?? [])];
  const messages: RawMessageRecord[] = [];
  const files: StoredFileRecord[] = [];

  const repo: LineWebhookRepository = {
    async findActiveBotBySlug(botSlug) {
      return botSlug === bot.botSlug ? bot : null;
    },
    async findOrCreateGroup(input) {
      const existing = groups.find((g) => g.lineGroupId === input.lineGroupId);
      if (existing) {
        return existing;
      }
      const created: LineGroupRecord = {
        id: `grp_${groups.length + 1}`,
        lineGroupId: input.lineGroupId,
        groupName: `Group ${input.lineGroupId.slice(0, 6)}`,
        lineBotId: input.lineBotId,
        agentId: input.agentId,
        pdpaLane: "LANE_A_STANDARD",
        isActive: false,
      };
      groups.push(created);
      return created;
    },
    async saveRawMessage(input) {
      const created: RawMessageRecord = {
        id: `msg_${messages.length + 1}`,
        ...input,
      };
      messages.push(created);
      return created;
    },
    async saveStoredFile(input) {
      const created: StoredFileRecord = {
        id: `file_${files.length + 1}`,
        ...input,
      };
      files.push(created);
      return created;
    },
  };

  return { repo, groups, messages, files };
}

describe("Multi-OA LINE Webhook Gateway & Safe Media Storage", () => {
  it("rejects missing or invalid X-Line-Signature with 401 and unknown bot with 404", async () => {
    const { repo } = createInMemoryWebhookRepo();
    const rawBody = JSON.stringify({ events: [] });

    await expect(
      processLineWebhook({
        botSlug: "ems-main",
        rawBody,
        signatureHeader: "invalid-signature",
        encryptionKeyHex: ENC_KEY,
        repo,
      }),
    ).rejects.toMatchObject({ statusCode: 401 });

    await expect(
      processLineWebhook({
        botSlug: "unknown-bot",
        rawBody,
        signatureHeader: signBody(rawBody),
        encryptionKeyHex: ENC_KEY,
        repo,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("auto-registers unknown LINE groups as inactive and skips ingestion", async () => {
    const { repo, groups, messages } = createInMemoryWebhookRepo();
    const rawBody = JSON.stringify({
      events: [
        {
          type: "message",
          timestamp: 1765500000000,
          source: { type: "group", groupId: "C_NEW_GROUP_1", userId: "U_1" },
          message: { id: "m1", type: "text", text: "แจ้งเหตุฉุกเฉิน" },
        },
      ],
    });

    const result = await processLineWebhook({
      botSlug: "ems-main",
      rawBody,
      signatureHeader: signBody(rawBody),
      encryptionKeyHex: ENC_KEY,
      repo,
    });

    expect(result.ignoredInactive).toBe(1);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.isActive).toBe(false);
    expect(messages).toHaveLength(0);
  });

  it("flags noise messages without ingestion and saves valid active text", async () => {
    expect(isNoiseLineMessage("sticker")).toBe(true);
    expect(isNoiseLineMessage("text", "รับทราบค่ะ")).toBe(true);
    expect(isNoiseLineMessage("text", "ขอบคุณครับ")).toBe(true);
    expect(isNoiseLineMessage("text", "ok")).toBe(true);
    expect(isNoiseLineMessage("text", "ออกเหตุ 1669 ผู้ป่วยหมดสติ")).toBe(false);

    const { repo, messages } = createInMemoryWebhookRepo({
      groups: [
        {
          id: "grp_1",
          lineGroupId: "C_ACTIVE_EMS",
          groupName: "EMS Dispatch",
          lineBotId: "bot_ems",
          agentId: "agent_ems",
          pdpaLane: "LANE_A_STANDARD",
          isActive: true,
        },
      ],
    });

    const rawBody = JSON.stringify({
      events: [
        {
          type: "message",
          timestamp: 1765500000000,
          source: { type: "group", groupId: "C_ACTIVE_EMS", userId: "U_1" },
          message: { id: "m_noise", type: "text", text: "รับทราบ" },
        },
        {
          type: "message",
          timestamp: 1765500005000,
          source: { type: "group", groupId: "C_ACTIVE_EMS", userId: "U_2" },
          message: { id: "m_real", type: "text", text: "รถกู้ชีพ 1 ออกเหตุ" },
        },
      ],
    });

    const result = await processLineWebhook({
      botSlug: "ems-main",
      rawBody,
      signatureHeader: signBody(rawBody),
      encryptionKeyHex: ENC_KEY,
      repo,
    });

    expect(result.noiseSaved).toBe(1);
    expect(result.ingestedMessages).toBe(1);
    expect(messages[0]).toMatchObject({ isNoise: true, triageStatus: "SKIPPED" });
    expect(messages[1]).toMatchObject({ isNoise: false, triageStatus: "PENDING" });
  });

  it("sanitizes path traversal filenames and rejects media larger than 20 MB", async () => {
    const safePath = buildSafeUploadPath({
      storageRoot: "/app/storage/uploads",
      agentId: "agent_ems",
      lineMessageId: "msg_100",
      originalFileName: "../../etc/passwd\\..\\secret.pdf",
      mimeType: "application/pdf",
    });

    const normalized = safePath.replaceAll("\\", "/");
    expect(normalized.startsWith(path.resolve("/app/storage/uploads/agent_ems").replaceAll("\\", "/"))).toBe(true);
    expect(normalized).not.toContain("..");

    const { repo, files } = createInMemoryWebhookRepo({
      groups: [
        {
          id: "grp_1",
          lineGroupId: "C_ACTIVE_EMS",
          groupName: "EMS Dispatch",
          lineBotId: "bot_ems",
          agentId: "agent_ems",
          pdpaLane: "LANE_A_STANDARD",
          isActive: true,
        },
      ],
    });

    const oversized = Buffer.alloc(20 * 1024 * 1024 + 1, 1);
    const writeMock = vi.fn(async () => undefined);
    const rawBody = JSON.stringify({
      events: [
        {
          type: "message",
          timestamp: 1765500000000,
          source: { type: "group", groupId: "C_ACTIVE_EMS", userId: "U_1" },
          message: { id: "m_big", type: "file", fileName: "huge.pdf" },
        },
      ],
    });

    await expect(
      processLineWebhook({
        botSlug: "ems-main",
        rawBody,
        signatureHeader: signBody(rawBody),
        encryptionKeyHex: ENC_KEY,
        repo,
        contentFetcher: async () => ({
          data: oversized,
          mimeType: "application/pdf",
        }),
        fileSink: writeMock,
      }),
    ).rejects.toMatchObject({ statusCode: 413 });

    expect(writeMock).not.toHaveBeenCalled();
    expect(files).toHaveLength(0);
  });

  it("downloads media immediately and encrypts at rest with 90-day TTL for LANE_B_STRICT_PHI", async () => {
    const writtenFiles: Array<{ path: string; bytes: Buffer }> = [];
    const now = new Date("2026-12-12T10:00:00.000Z");

    const { repo, files } = createInMemoryWebhookRepo({
      groups: [
        {
          id: "grp_refer",
          lineGroupId: "C_REFER_PHI",
          groupName: "Refer Center",
          lineBotId: "bot_ems",
          agentId: "agent_refer",
          pdpaLane: "LANE_B_STRICT_PHI",
          isActive: true,
        },
      ],
    });

    const rawBytes = Buffer.from("PHI-IMAGE-BYTES-HN-999999", "utf8");
    const rawBody = JSON.stringify({
      events: [
        {
          type: "message",
          timestamp: now.getTime(),
          source: { type: "group", groupId: "C_REFER_PHI", userId: "U_DOC" },
          message: { id: "m_phi_img", type: "image" },
        },
      ],
    });

    const result = await processLineWebhook({
      botSlug: "ems-main",
      rawBody,
      signatureHeader: signBody(rawBody),
      encryptionKeyHex: ENC_KEY,
      repo,
      now,
      contentFetcher: async () => ({
        data: rawBytes,
        mimeType: "image/jpeg",
      }),
      fileSink: async (targetPath, bytes) => {
        writtenFiles.push({ path: targetPath, bytes });
      },
    });

    expect(result.savedFiles).toBe(1);
    expect(writtenFiles).toHaveLength(1);
    const savedBytes = writtenFiles[0]?.bytes ?? Buffer.alloc(0);
    expect(Buffer.compare(savedBytes, rawBytes)).not.toBe(0);
    expect(Buffer.compare(decryptBuffer(savedBytes, ENC_KEY), rawBytes)).toBe(0);

    expect(files[0]?.isEncryptedPhi).toBe(true);
    expect(files[0]?.expiresAt?.toISOString()).toBe("2027-03-12T10:00:00.000Z");
  });

  it("encrypts text messages at rest for LANE_B_STRICT_PHI groups", async () => {
    const { repo, messages } = createInMemoryWebhookRepo({
      groups: [
        {
          id: "grp_refer",
          lineGroupId: "C_REFER_PHI",
          groupName: "Refer Center",
          lineBotId: "bot_ems",
          agentId: "agent_refer",
          pdpaLane: "LANE_B_STRICT_PHI",
          isActive: true,
        },
      ],
    });

    const phiText = "ส่งต่อผู้ป่วย HN 1234567 เลขบัตร 1100100123456";
    const rawBody = JSON.stringify({
      events: [
        {
          type: "message",
          timestamp: 1765500000000,
          source: { type: "group", groupId: "C_REFER_PHI", userId: "U_DOC" },
          message: { id: "m_phi_txt", type: "text", text: phiText },
        },
      ],
    });

    await processLineWebhook({
      botSlug: "ems-main",
      rawBody,
      signatureHeader: signBody(rawBody),
      encryptionKeyHex: ENC_KEY,
      repo,
    });

    const saved = messages[0]?.rawTextRedacted ?? "";
    expect(saved).not.toContain("1100100123456");
    expect(decryptSecret(saved, ENC_KEY)).toBe(phiText);
  });
});
