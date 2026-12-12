import { describe, expect, it } from "vitest";
import {
  buildSessionCookieOptions,
  signSessionToken,
  verifyOAuthState,
  verifySessionToken,
} from "@/lib/auth/session";

const SESSION_SECRET = "sprint1-test-session-secret-minimum-32-bytes";

describe("Signed session cookies and CSRF state", () => {
  it("signs and verifies session payload round-trip", () => {
    const now = new Date("2026-12-12T10:00:00.000Z");
    const signed = signSessionToken(
      { userId: "usr_1", lineUserId: "Uabc123" },
      SESSION_SECRET,
      now,
    );

    const verified = verifySessionToken(
      signed,
      SESSION_SECRET,
      new Date("2026-12-12T12:00:00.000Z"),
    );

    expect(verified?.userId).toBe("usr_1");
    expect(verified?.lineUserId).toBe("Uabc123");
  });

  it("rejects tampered signature, tampered payload, or expired session", () => {
    const now = new Date("2026-12-12T10:00:00.000Z");
    const signed = signSessionToken(
      { userId: "usr_1", lineUserId: "Uabc123" },
      SESSION_SECRET,
      now,
    );
    const [payloadPart, sigPart] = signed.split(".");

    const tamperedSig = `${payloadPart}.${"0".repeat((sigPart ?? "").length)}`;
    const forgedPayload = Buffer.from(
      JSON.stringify({ userId: "usr_admin", lineUserId: "Uhack", exp: 9999999999 }),
    ).toString("base64url");

    expect(verifySessionToken(tamperedSig, SESSION_SECRET, now)).toBeNull();
    expect(
      verifySessionToken(`${forgedPayload}.${sigPart}`, SESSION_SECRET, now),
    ).toBeNull();
    expect(verifySessionToken(signed, "other-secret-at-least-32-characters", now)).toBeNull();
    expect(
      verifySessionToken(
        signed,
        SESSION_SECRET,
        new Date("2026-12-13T10:00:00.000Z"),
      ),
    ).toBeNull();
  });

  it("validates CSRF OAuth state timing-safely and builds secure cookie flags", () => {
    expect(verifyOAuthState("state_abc_123", "state_abc_123")).toBe(true);
    expect(verifyOAuthState("state_abc_123", "wrong_state")).toBe(false);
    expect(verifyOAuthState(undefined, "state_abc_123")).toBe(false);
    expect(verifyOAuthState("", "")).toBe(false);

    expect(buildSessionCookieOptions(true)).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });
  });
});
