import { describe, expect, it } from "vitest";
import {
  consumeExportToken,
  issueExportToken,
  type ExportTokenRecord,
  type ExportTokenRepository,
} from "@/lib/security/export-tokens";

function createInMemoryTokenRepo(): {
  repo: ExportTokenRepository;
  records: ExportTokenRecord[];
} {
  const records: ExportTokenRecord[] = [];
  const repo: ExportTokenRepository = {
    async create(input) {
      const record: ExportTokenRecord = {
        id: `tok_${records.length + 1}`,
        tokenHash: input.tokenHash,
        requestedByUserId: input.requestedByUserId,
        agentId: input.agentId,
        targetTable: input.targetTable,
        expiresAt: input.expiresAt,
        usedAt: null,
      };
      records.push(record);
      return record;
    },
    async findByHash(tokenHash) {
      return records.find((item) => item.tokenHash === tokenHash) ?? null;
    },
    async markUsedIfUnused(id, now) {
      const found = records.find((item) => item.id === id);
      if (!found || found.usedAt !== null) {
        return false;
      }
      found.usedAt = now;
      return true;
    },
  };
  return { repo, records };
}

describe("One-Time Export Token Manager", () => {
  it("stores only SHA-256 hash, binds to user, and expires in 15 minutes", async () => {
    const { repo, records } = createInMemoryTokenRepo();
    const now = new Date("2026-12-12T10:00:00.000Z");

    const issued = await issueExportToken(repo, {
      requestedByUserId: "user_admin_1",
      agentId: "agent_ems",
      targetTable: "ems_operations",
      now,
    });

    expect(issued.rawToken.length).toBeGreaterThanOrEqual(32);
    expect(records).toHaveLength(1);
    expect(records[0]?.tokenHash).not.toBe(issued.rawToken);
    expect(records[0]?.tokenHash).toHaveLength(64);
    expect(records[0]?.expiresAt.toISOString()).toBe("2026-12-12T10:15:00.000Z");

    const consumed = await consumeExportToken(repo, {
      rawToken: issued.rawToken,
      actingUserId: "user_admin_1",
      now: new Date("2026-12-12T10:05:00.000Z"),
    });
    expect(consumed.targetTable).toBe("ems_operations");
  });

  it("rejects second use of the same token with 410", async () => {
    const { repo } = createInMemoryTokenRepo();
    const now = new Date("2026-12-12T10:00:00.000Z");
    const issued = await issueExportToken(repo, {
      requestedByUserId: "user_admin_1",
      agentId: "agent_ems",
      targetTable: "ems_operations",
      now,
    });

    await consumeExportToken(repo, {
      rawToken: issued.rawToken,
      actingUserId: "user_admin_1",
      now,
    });

    await expect(
      consumeExportToken(repo, {
        rawToken: issued.rawToken,
        actingUserId: "user_admin_1",
        now,
      }),
    ).rejects.toMatchObject({ statusCode: 410, code: "TOKEN_ALREADY_USED" });
  });

  it("rejects expired token after 15 minutes with 410", async () => {
    const { repo } = createInMemoryTokenRepo();
    const issued = await issueExportToken(repo, {
      requestedByUserId: "user_admin_1",
      agentId: "agent_ems",
      targetTable: "ems_operations",
      now: new Date("2026-12-12T10:00:00.000Z"),
    });

    await expect(
      consumeExportToken(repo, {
        rawToken: issued.rawToken,
        actingUserId: "user_admin_1",
        now: new Date("2026-12-12T10:15:01.000Z"),
      }),
    ).rejects.toMatchObject({ statusCode: 410, code: "TOKEN_EXPIRED" });
  });

  it("rejects token used by a different user with 403 and unknown token with 404", async () => {
    const { repo } = createInMemoryTokenRepo();
    const now = new Date("2026-12-12T10:00:00.000Z");
    const issued = await issueExportToken(repo, {
      requestedByUserId: "user_admin_1",
      agentId: "agent_ems",
      targetTable: "ems_operations",
      now,
    });

    await expect(
      consumeExportToken(repo, {
        rawToken: issued.rawToken,
        actingUserId: "user_attacker",
        now,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: "TOKEN_USER_MISMATCH" });

    await expect(
      consumeExportToken(repo, {
        rawToken: "non-existent-token-value",
        actingUserId: "user_admin_1",
        now,
      }),
    ).rejects.toMatchObject({ statusCode: 404, code: "TOKEN_NOT_FOUND" });
  });
});
