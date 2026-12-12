import { describe, expect, it, vi } from "vitest";
import {
  assertActiveUser,
  assertAgentAccess,
  assertSuperAdmin,
  requireAgentAccess,
  requireSuperAdmin,
  toAuthErrorResponse,
  type AuthenticatedActor,
} from "@/lib/rbac";

function makeActor(
  overrides: Partial<AuthenticatedActor>,
): AuthenticatedActor {
  return {
    id: "usr_1",
    lineUserId: "U_TEST",
    displayName: "Test User",
    role: "USER",
    status: "ACTIVE",
    scopes: [],
    ...overrides,
  };
}

describe("RBAC Authorization Engine & IDOR Protection", () => {
  it("rejects unauthenticated, PENDING, and SUSPENDED users across all resources", () => {
    expect(() => assertActiveUser(null)).toThrowError(/Authentication/);
    expect(() =>
      assertSuperAdmin(makeActor({ role: "SUPER_ADMIN", status: "PENDING" })),
    ).toThrowError(/pending/i);
    expect(() =>
      assertAgentAccess(
        makeActor({
          role: "USER",
          status: "PENDING",
          scopes: [{ agentId: "ems", canEditDb: false, canExportDb: false }],
        }),
        "ems",
        "READ",
      ),
    ).toThrowError(/pending/i);
    expect(() =>
      assertAgentAccess(
        makeActor({
          role: "USER",
          status: "SUSPENDED",
          scopes: [{ agentId: "ems", canEditDb: false, canExportDb: false }],
        }),
        "ems",
        "READ",
      ),
    ).toThrowError(/suspended/i);
  });

  it("blocks USER assigned to ems from reading er, editing ems, or accessing super-admin APIs", () => {
    const emsUser = makeActor({
      role: "USER",
      status: "ACTIVE",
      scopes: [{ agentId: "ems", canEditDb: true, canExportDb: true }],
    });

    expect(() => assertAgentAccess(emsUser, "ems", "READ")).not.toThrow();
    expect(() => assertAgentAccess(emsUser, "er", "READ")).toThrowError(
      /Forbidden/,
    );
    expect(() => assertAgentAccess(emsUser, "ems", "EDIT_DB")).toThrowError(
      /Forbidden/,
    );
    expect(() => assertAgentAccess(emsUser, "ems", "EXPORT_DB")).toThrowError(
      /Forbidden/,
    );
    expect(() => assertSuperAdmin(emsUser)).toThrowError(/Forbidden/);
  });

  it("allows ADMIN_WHITELIST scoped ems READ/EDIT/EXPORT but blocks er and system settings", () => {
    const emsAdmin = makeActor({
      role: "ADMIN_WHITELIST",
      status: "ACTIVE",
      scopes: [{ agentId: "ems", canEditDb: true, canExportDb: true }],
    });

    expect(() => assertAgentAccess(emsAdmin, "ems", "READ")).not.toThrow();
    expect(() => assertAgentAccess(emsAdmin, "ems", "EDIT_DB")).not.toThrow();
    expect(() =>
      assertAgentAccess(emsAdmin, "ems", "EXPORT_DB"),
    ).not.toThrow();

    expect(() => assertAgentAccess(emsAdmin, "er", "READ")).toThrowError(
      /Forbidden/,
    );
    expect(() => assertAgentAccess(emsAdmin, "er", "EDIT_DB")).toThrowError(
      /Forbidden/,
    );
    expect(() => assertSuperAdmin(emsAdmin)).toThrowError(/Forbidden/);
  });

  it("allows SUPER_ADMIN across all agents and system settings", () => {
    const superAdmin = makeActor({
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      scopes: [],
    });

    expect(() => assertSuperAdmin(superAdmin)).not.toThrow();
    expect(() =>
      assertAgentAccess(superAdmin, "ems", "EDIT_DB"),
    ).not.toThrow();
    expect(() =>
      assertAgentAccess(superAdmin, "er", "EXPORT_DB"),
    ).not.toThrow();
    expect(() =>
      assertAgentAccess(superAdmin, "refer", "READ"),
    ).not.toThrow();
  });

  it("disables dev-login route strictly in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { POST } = await import("@/app/api/auth/dev-login/route");

    const response = await POST(
      new Request("http://localhost:3000/api/auth/dev-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lineUserId: "U_ANY" }),
      }),
    );

    vi.unstubAllEnvs();
    expect(response.status).toBe(404);
  });

  it("enforces requireSuperAdmin and requireAgentAccess HTTP status codes", async () => {
    const pendingLoader = async () =>
      makeActor({ role: "USER", status: "PENDING" });
    try {
      await requireAgentAccess("ems", "READ", pendingLoader);
      throw new Error("Expected AuthError");
    } catch (err) {
      const response = toAuthErrorResponse(err);
      expect(response?.status).toBe(403);
    }

    const adminLoader = async () =>
      makeActor({
        role: "ADMIN_WHITELIST",
        status: "ACTIVE",
        scopes: [{ agentId: "ems", canEditDb: true, canExportDb: false }],
      });
    await expect(
      requireAgentAccess("ems", "EDIT_DB", adminLoader),
    ).resolves.toMatchObject({ role: "ADMIN_WHITELIST" });
    await expect(
      requireAgentAccess("er", "READ", adminLoader),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(requireSuperAdmin(adminLoader)).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
