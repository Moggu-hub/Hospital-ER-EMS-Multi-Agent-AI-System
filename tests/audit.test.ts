import { describe, expect, it } from "vitest";
import { writeAuditLog, type AuditLogRecordInput } from "@/lib/audit";

describe("Immutable Audit Logger", () => {
  it("writes complete audit record and redacts secret fields in JSON diffs", async () => {
    const written: AuditLogRecordInput[] = [];
    const writer = {
      auditLog: {
        create: async ({ data }: { data: AuditLogRecordInput }) => {
          written.push(data);
          return { id: "audit_1" };
        },
      },
    };

    await writeAuditLog(writer, {
      actorUserId: "user_admin_1",
      agentId: "agent_ems",
      tableName: "line_bots",
      recordId: "bot_1",
      action: "UPDATE",
      beforeJson: {
        name: "EMS Bot",
        encryptedChannelSecret: "v1:aa:bb:cc",
        nested: { accessToken: "raw-secret-token" },
      },
      afterJson: {
        name: "EMS Bot v2",
        channelSecret: "new-secret",
        password: "secret-password",
      },
      ipAddress: "10.0.0.5",
    });

    expect(written).toHaveLength(1);
    const entry = written[0];
    expect(entry?.actorUserId).toBe("user_admin_1");
    expect(entry?.tableName).toBe("line_bots");
    expect(entry?.action).toBe("UPDATE");
    expect(JSON.stringify(entry?.beforeJson)).not.toContain("v1:aa:bb:cc");
    expect(JSON.stringify(entry?.beforeJson)).not.toContain("raw-secret-token");
    expect(JSON.stringify(entry?.afterJson)).not.toContain("new-secret");
    expect(JSON.stringify(entry?.afterJson)).not.toContain("secret-password");
  });

  it("redacts system config secrets and one-time setup tokens in JSON diffs", async () => {
    const written: AuditLogRecordInput[] = [];
    const writer = {
      auditLog: {
        create: async ({ data }: { data: AuditLogRecordInput }) => {
          written.push(data);
          return { id: "audit_sys_1" };
        },
      },
    };

    await writeAuditLog(writer, {
      actorUserId: "user_super_1",
      tableName: "system_configs",
      recordId: "default",
      action: "UPDATE",
      beforeJson: {
        encryptedGeminiApiKey: "v1:old:tag:cipher",
        encryptedLineLoginSecret: "v1:old2:tag2:cipher2",
        setupTokenHash: "sha256_hash_secret_val",
      },
      afterJson: {
        geminiApiKey: "raw_gemini_secret_value",
        lineLoginChannelSecret: "raw_line_login_secret_val",
        setupToken: "raw_one_time_setup_token",
      },
    });

    const serialized = JSON.stringify(written[0]);
    expect(serialized).not.toContain("v1:old:tag:cipher");
    expect(serialized).not.toContain("v1:old2:tag2:cipher2");
    expect(serialized).not.toContain("sha256_hash_secret_val");
    expect(serialized).not.toContain("raw_gemini_secret_value");
    expect(serialized).not.toContain("raw_line_login_secret_val");
    expect(serialized).not.toContain("raw_one_time_setup_token");
  });
});
