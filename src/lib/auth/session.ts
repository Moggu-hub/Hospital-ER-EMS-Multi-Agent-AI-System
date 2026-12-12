// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { createHmac } from "node:crypto";
import { timingSafeEqualString } from "@/lib/security/crypto";

export const SESSION_COOKIE_NAME = "er_line_session";
export const OAUTH_STATE_COOKIE_NAME = "er_line_oauth_state";

const SESSION_TTL_SECONDS = 60 * 60 * 12;
const OAUTH_STATE_TTL_SECONDS = 60 * 10;

export interface SessionPayload {
  userId: string;
  lineUserId: string;
  exp: number;
}

function signPayload(encodedPayload: string, signingKey: string): string {
  return createHmac("sha256", signingKey)
    .update(encodedPayload, "utf8")
    .digest("base64url");
}

export function signSessionToken(
  input: { userId: string; lineUserId: string },
  signingKey: string,
  now = new Date(),
): string {
  if (signingKey.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters.");
  }
  const payload: SessionPayload = {
    userId: input.userId,
    lineUserId: input.lineUserId,
    exp: Math.floor(now.getTime() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signPayload(encoded, signingKey);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  cookieValue: string | undefined,
  signingKey: string,
  now = new Date(),
): SessionPayload | null {
  if (!cookieValue || signingKey.length < 32) {
    return null;
  }
  const parts = cookieValue.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const encoded = parts.at(0) ?? "";
  const providedSig = parts.at(1) ?? "";
  const expectedSig = signPayload(encoded, signingKey);

  if (!timingSafeEqualString(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.userId !== "string" ||
      typeof parsed.lineUserId !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(now.getTime() / 1000)) {
      return null;
    }
    return {
      userId: parsed.userId,
      lineUserId: parsed.lineUserId,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function verifyOAuthState(
  expectedValue: string | undefined,
  returnedValue: string | undefined,
): boolean {
  if (!expectedValue || !returnedValue) {
    return false;
  }
  return timingSafeEqualString(expectedValue, returnedValue);
}

export function buildSessionCookieOptions(isProduction: boolean) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function buildOAuthStateCookieOptions(isProduction: boolean) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: "/",
    maxAge: OAUTH_STATE_TTL_SECONDS,
  };
}
