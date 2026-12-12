import { describe, expect, it, vi } from "vitest";
import {
  buildLineAuthorizeUrl,
  exchangeLineCodeForProfile,
  handleLineCallback,
  upsertAuthenticatedUser,
  type AuthUserRecord,
  type AuthUserRepository,
} from "@/lib/auth/line-oauth";

function createInMemoryAuthRepo(
  initial: AuthUserRecord[] = [],
): AuthUserRepository & { users: AuthUserRecord[] } {
  const users = [...initial];
  return {
    users,
    async findByLineUserId(lineUserId) {
      return users.find((user) => user.lineUserId === lineUserId) ?? null;
    },
    async createUser(input) {
      const created: AuthUserRecord = {
        id: `usr_${users.length + 1}`,
        lineUserId: input.lineUserId,
        displayName: input.displayName,
        pictureUrl: input.pictureUrl,
        role: input.role,
        status: input.status,
      };
      users.push(created);
      return created;
    },
    async updateProfile(id, input) {
      const existing = users.find((user) => user.id === id);
      if (!existing) {
        throw new Error("User not found");
      }
      existing.displayName = input.displayName;
      existing.pictureUrl = input.pictureUrl;
      if (input.role) {
        existing.role = input.role;
      }
      if (input.status) {
        existing.status = input.status;
      }
      return existing;
    },
  };
}

describe("LINE Login OAuth & Pending Gate bootstrap", () => {
  it("builds a valid LINE Login v2.1 authorization URL", () => {
    const url = buildLineAuthorizeUrl({
      channelId: "2000123456",
      redirectUri: "https://er.example.com/api/auth/line/callback",
      state: "csrf_state_token_123",
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://access.line.me");
    expect(parsed.pathname).toBe("/oauth2/v2.1/authorize");
    expect(parsed.searchParams.get("client_id")).toBe("2000123456");
    expect(parsed.searchParams.get("state")).toBe("csrf_state_token_123");
  });

  it("auto-bootstraps SUPER_ADMIN when lineUserId matches SUPER_ADMIN_LINE_USER_ID", async () => {
    const repo = createInMemoryAuthRepo();

    const user = await upsertAuthenticatedUser(repo, {
      profile: {
        lineUserId: "U_SUPER_OWNER",
        displayName: "Dr. Pittayut",
        pictureUrl: "https://img.example.com/p.png",
      },
      superAdminLineUserId: "U_SUPER_OWNER",
    });

    expect(user.role).toBe("SUPER_ADMIN");
    expect(user.status).toBe("ACTIVE");
  });

  it("creates first-time non-admin users as USER + PENDING and preserves existing role on re-login", async () => {
    const repo = createInMemoryAuthRepo();

    const firstLogin = await upsertAuthenticatedUser(repo, {
      profile: {
        lineUserId: "U_NURSE_01",
        displayName: "Nurse A",
        pictureUrl: null,
      },
      superAdminLineUserId: "U_SUPER_OWNER",
    });

    expect(firstLogin.role).toBe("USER");
    expect(firstLogin.status).toBe("PENDING");

    // Simulate admin approving nurse with ADMIN_WHITELIST
    firstLogin.role = "ADMIN_WHITELIST";
    firstLogin.status = "ACTIVE";

    const secondLogin = await upsertAuthenticatedUser(repo, {
      profile: {
        lineUserId: "U_NURSE_01",
        displayName: "Nurse A Updated",
        pictureUrl: "https://img.example.com/n.png",
      },
      superAdminLineUserId: "U_SUPER_OWNER",
    });

    expect(secondLogin.role).toBe("ADMIN_WHITELIST");
    expect(secondLogin.status).toBe("ACTIVE");
    expect(secondLogin.displayName).toBe("Nurse A Updated");
  });

  it("exchanges OAuth code and rejects CSRF state mismatch with 403", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "line_at_123" }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            userId: "U_STAFF_01",
            displayName: "Staff ER",
            pictureUrl: "https://img.example.com/s.png",
          }),
          { status: 200 },
        ),
      );

    const profile = await exchangeLineCodeForProfile({
      code: "auth_code_1",
      redirectUri: "https://er.example.com/api/auth/line/callback",
      channelId: "cid",
      channelSecret: "csec",
      fetchFn: mockFetch,
    });

    expect(profile.lineUserId).toBe("U_STAFF_01");

    const repo = createInMemoryAuthRepo();
    await expect(
      handleLineCallback({
        code: "auth_code_1",
        returnedState: "attacker_state",
        expectedState: "valid_cookie_state",
        redirectUri: "https://er.example.com/api/auth/line/callback",
        channelId: "cid",
        channelSecret: "csec",
        superAdminLineUserId: "U_SUPER_OWNER",
        repo,
        fetchFn: mockFetch,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: "CSRF_STATE_MISMATCH" });
  });
});
