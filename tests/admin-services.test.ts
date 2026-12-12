import { describe, expect, it } from "vitest";
import {
  createAgentAdmin,
  createLineBotAdmin,
  updateLineGroupAdmin,
  updateUserAccessAdmin,
  type AdminAgentView,
  type AdminBotRecord,
  type AdminGroupView,
  type AdminServiceRepository,
  type AdminUserView,
} from "@/lib/admin/admin-service";
import type { AuditLogRecordInput } from "@/lib/audit";
import type { AuthenticatedActor } from "@/lib/rbac";
import { decryptSecret } from "@/lib/security/crypto";

const ENC_KEY = "0123456789abcdef".repeat(4);

const SUPER_ADMIN_ACTOR: AuthenticatedActor = {
  id: "usr_super",
  lineUserId: "U_SUPER",
  displayName: "Dr. Owner",
  role: "SUPER_ADMIN",
  status: "ACTIVE",
  scopes: [],
};

const REGULAR_ADMIN_ACTOR: AuthenticatedActor = {
  id: "usr_admin",
  lineUserId: "U_ADMIN",
  displayName: "EMS Admin",
  role: "ADMIN_WHITELIST",
  status: "ACTIVE",
  scopes: [{ agentId: "agent_ems", canEditDb: true, canExportDb: true }],
};

function createMockAdminRepo() {
  const audits: AuditLogRecordInput[] = [];
  const users: AdminUserView[] = [
    {
      id: "usr_super",
      lineUserId: "U_SUPER",
      displayName: "Dr. Owner",
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      scopes: [],
    },
    {
      id: "usr_nurse",
      lineUserId: "U_NURSE",
      displayName: "Nurse ER",
      role: "USER",
      status: "PENDING",
      scopes: [],
    },
  ];
  const agents: AdminAgentView[] = [
    {
      id: "agent_ems",
      slug: "ems",
      name: "EMS Agent",
      description: "EMS",
      systemPrompt: "EMS prompt with citation rule.",
      defaultModel: "gemini-2.5-flash",
      isActive: true,
      isMaster: false,
    },
  ];
  const bots: AdminBotRecord[] = [];
  const groups: AdminGroupView[] = [
    {
      id: "grp_1",
      lineGroupId: "C_NEW_1",
      groupName: "New Group",
      lineBotId: "bot_1",
      agentId: "agent_ems",
      pdpaLane: "LANE_A_STANDARD",
      isActive: false,
    },
  ];

  const repo: AdminServiceRepository = {
    async updateUserWithScopes(userId, input, writeAudit) {
      const target = users.find((u) => u.id === userId) ?? null;
      if (!target) {
        return null;
      }
      const before = { ...target };
      target.role = input.role;
      target.status = input.status;
      target.scopes = [...input.scopes];
      await writeAudit({
        auditLog: {
          create: async ({ data }) => {
            audits.push(data);
            return { id: `audit_${audits.length}` };
          },
        },
      }, before, target);
      return target;
    },
    async findUserById(userId) {
      return users.find((u) => u.id === userId) ?? null;
    },
    async createAgentWithAudit(input, writeAudit) {
      const created = {
        id: `agent_${agents.length + 1}`,
        description: input.description ?? null,
        ...input,
      };
      agents.push(created);
      await writeAudit(
        {
          auditLog: {
            create: async ({ data }) => {
              audits.push(data);
              return { id: `audit_${audits.length}` };
            },
          },
        },
        created,
      );
      return created;
    },
    async updateAgentWithAudit() {
      return null;
    },
    async createBotWithAudit(input, writeAudit) {
      const created = {
        id: `bot_${bots.length + 1}`,
        ...input,
      };
      bots.push(created);
      await writeAudit(
        {
          auditLog: {
            create: async ({ data }) => {
              audits.push(data);
              return { id: `audit_${audits.length}` };
            },
          },
        },
        created,
      );
      return created;
    },
    async updateBotWithAudit() {
      return null;
    },
    async updateGroupWithAudit(groupId, input, writeAudit) {
      const target = groups.find((g) => g.id === groupId) ?? null;
      if (!target) {
        return null;
      }
      const before = { ...target };
      Object.assign(target, input);
      await writeAudit(
        {
          auditLog: {
            create: async ({ data }) => {
              audits.push(data);
              return { id: `audit_${audits.length}` };
            },
          },
        },
        before,
        target,
      );
      return target;
    },
  };

  return { repo, audits, bots };
}

describe("Admin control services & atomic AuditLog", () => {
  it("approves user, clamps USER scopes to read-only, writes AuditLog, and blocks self-lockout", async () => {
    const { repo, audits } = createMockAdminRepo();

    const updated = await updateUserAccessAdmin(repo, {
      actor: SUPER_ADMIN_ACTOR,
      targetUserId: "usr_nurse",
      input: {
        role: "USER",
        status: "ACTIVE",
        scopes: [{ agentId: "agent_ems", canEditDb: true, canExportDb: true }],
      },
      ipAddress: "10.0.0.1",
    });

    expect(updated.status).toBe("ACTIVE");
    expect(updated.scopes[0]).toEqual({
      agentId: "agent_ems",
      canEditDb: false,
      canExportDb: false,
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.tableName).toBe("users");

    await expect(
      updateUserAccessAdmin(repo, {
        actor: SUPER_ADMIN_ACTOR,
        targetUserId: "usr_super",
        input: { role: "USER", status: "SUSPENDED", scopes: [] },
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("encrypts LINE bot credentials with AES-256-GCM and redacts secrets from AuditLog", async () => {
    const { repo, audits, bots } = createMockAdminRepo();

    const created = await createLineBotAdmin(repo, {
      actor: SUPER_ADMIN_ACTOR,
      encryptionKeyHex: ENC_KEY,
      input: {
        botSlug: "ems-oa",
        name: "EMS Official",
        channelId: "1650000000",
        channelSecret: "raw_channel_secret_value_1234",
        accessToken: "raw_channel_access_token_value_123456",
        agentId: "agent_ems",
        isMasterBot: false,
        isActive: true,
      },
    });

    expect(created.maskedChannelSecret).not.toContain("raw_channel_secret");
    expect(created.maskedAccessToken).not.toContain("raw_channel_access_token");
    expect(decryptSecret(bots[0]?.encryptedChannelSecret ?? "", ENC_KEY)).toBe(
      "raw_channel_secret_value_1234",
    );
    expect(JSON.stringify(audits[0]?.afterJson)).not.toContain(
      "raw_channel_secret_value_1234",
    );
    expect(JSON.stringify(audits[0]?.afterJson)).not.toContain(
      "raw_channel_access_token_value_123456",
    );
  });

  it("creates agents, activates groups on PDPA Lane B, and blocks non-SUPER_ADMIN callers", async () => {
    const { repo, audits } = createMockAdminRepo();

    await expect(
      createAgentAdmin(repo, {
        actor: REGULAR_ADMIN_ACTOR,
        input: {
          slug: "er",
          name: "ER Agent",
          systemPrompt: "ER prompt with citation requirement.",
          defaultModel: "gemini-2.5-flash",
          isActive: true,
          isMaster: false,
        },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    const createdAgent = await createAgentAdmin(repo, {
      actor: SUPER_ADMIN_ACTOR,
      input: {
        slug: "er",
        name: "ER Agent",
        systemPrompt: "ER prompt with citation requirement.",
        defaultModel: "gemini-2.5-pro",
        isActive: true,
        isMaster: false,
      },
    });
    expect(createdAgent.slug).toBe("er");

    const activatedGroup = await updateLineGroupAdmin(repo, {
      actor: SUPER_ADMIN_ACTOR,
      groupId: "grp_1",
      input: {
        isActive: true,
        pdpaLane: "LANE_B_STRICT_PHI",
        agentId: createdAgent.id,
      },
    });
    expect(activatedGroup.isActive).toBe(true);
    expect(activatedGroup.pdpaLane).toBe("LANE_B_STRICT_PHI");
    expect(audits).toHaveLength(2);
  });
});
