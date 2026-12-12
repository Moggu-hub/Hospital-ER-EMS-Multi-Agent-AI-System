// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import type { PrismaClient, UserRole, UserStatus } from "@/generated/prisma/client";
import { verifyOAuthState } from "@/lib/auth/session";
import { timingSafeEqualString } from "@/lib/security/crypto";

export interface LineProfile {
  lineUserId: string;
  displayName: string;
  pictureUrl: string | null;
}

export interface AuthUserRecord {
  id: string;
  lineUserId: string;
  displayName: string;
  pictureUrl: string | null;
  role: UserRole;
  status: UserStatus;
}

export interface AuthUserRepository {
  findByLineUserId(lineUserId: string): Promise<AuthUserRecord | null>;
  createUser(input: {
    lineUserId: string;
    displayName: string;
    pictureUrl: string | null;
    role: UserRole;
    status: UserStatus;
  }): Promise<AuthUserRecord>;
  updateProfile(
    id: string,
    input: {
      displayName: string;
      pictureUrl: string | null;
      role?: UserRole;
      status?: UserStatus;
    },
  ): Promise<AuthUserRecord>;
}

export class LineOAuthError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function buildLineAuthorizeUrl(params: {
  channelId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL("https://access.line.me/oauth2/v2.1/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.channelId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  url.searchParams.set("scope", "profile openid");
  return url.toString();
}

export async function exchangeLineCodeForProfile(params: {
  code: string;
  redirectUri: string;
  channelId: string;
  channelSecret: string;
  fetchFn?: typeof fetch;
}): Promise<LineProfile> {
  const fetchImpl = params.fetchFn ?? fetch;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.channelId,
    client_secret: params.channelSecret,
  });

  const tokenResp = await fetchImpl("https://api.line.me/oauth2/v2.1/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!tokenResp.ok) {
    throw new LineOAuthError(
      502,
      "LINE_TOKEN_EXCHANGE_FAILED",
      "Failed to exchange LINE Login authorization code.",
    );
  }

  const tokenPayload = (await tokenResp.json()) as { access_token?: string };
  if (!tokenPayload.access_token) {
    throw new LineOAuthError(
      502,
      "LINE_TOKEN_MISSING",
      "LINE token response did not include an access token.",
    );
  }

  const profileResp = await fetchImpl("https://api.line.me/v2/profile", {
    headers: { authorization: `Bearer ${tokenPayload.access_token}` },
  });
  if (!profileResp.ok) {
    throw new LineOAuthError(
      502,
      "LINE_PROFILE_FETCH_FAILED",
      "Failed to fetch LINE user profile.",
    );
  }

  const profileJson = (await profileResp.json()) as {
    userId?: string;
    displayName?: string;
    pictureUrl?: string;
  };
  if (!profileJson.userId || !profileJson.displayName) {
    throw new LineOAuthError(
      502,
      "LINE_PROFILE_INVALID",
      "LINE profile payload is missing userId or displayName.",
    );
  }

  return {
    lineUserId: profileJson.userId,
    displayName: profileJson.displayName,
    pictureUrl: profileJson.pictureUrl ?? null,
  };
}

export async function upsertAuthenticatedUser(
  repo: AuthUserRepository,
  params: {
    profile: LineProfile;
    superAdminLineUserId: string;
  },
): Promise<AuthUserRecord> {
  const isOwner = timingSafeEqualString(
    params.profile.lineUserId,
    params.superAdminLineUserId,
  );
  const existing = await repo.findByLineUserId(params.profile.lineUserId);

  if (!existing) {
    // Pending Gate: only the configured owner bootstraps as ACTIVE SUPER_ADMIN; everyone else waits for approval.
    return repo.createUser({
      lineUserId: params.profile.lineUserId,
      displayName: params.profile.displayName,
      pictureUrl: params.profile.pictureUrl,
      role: isOwner ? "SUPER_ADMIN" : "USER",
      status: isOwner ? "ACTIVE" : "PENDING",
    });
  }

  return repo.updateProfile(existing.id, {
    displayName: params.profile.displayName,
    pictureUrl: params.profile.pictureUrl,
    ...(isOwner ? { role: "SUPER_ADMIN", status: "ACTIVE" } : {}),
  });
}

export async function handleLineCallback(params: {
  code: string | null;
  returnedState: string | null;
  expectedState: string | undefined;
  redirectUri: string;
  channelId: string;
  channelSecret: string;
  superAdminLineUserId: string;
  repo: AuthUserRepository;
  fetchFn?: typeof fetch;
}): Promise<AuthUserRecord> {
  if (!verifyOAuthState(params.expectedState, params.returnedState ?? undefined)) {
    throw new LineOAuthError(
      403,
      "CSRF_STATE_MISMATCH",
      "Invalid or missing OAuth state parameter.",
    );
  }
  if (!params.code) {
    throw new LineOAuthError(400, "MISSING_CODE", "Missing OAuth code.");
  }

  const profile = await exchangeLineCodeForProfile({
    code: params.code,
    redirectUri: params.redirectUri,
    channelId: params.channelId,
    channelSecret: params.channelSecret,
    fetchFn: params.fetchFn,
  });

  return upsertAuthenticatedUser(params.repo, {
    profile,
    superAdminLineUserId: params.superAdminLineUserId,
  });
}

export function createPrismaAuthUserRepo(db: PrismaClient): AuthUserRepository {
  return {
    findByLineUserId(lineUserId) {
      return db.user.findUnique({ where: { lineUserId } });
    },
    createUser(input) {
      return db.user.create({ data: input });
    },
    updateProfile(id, input) {
      return db.user.update({ where: { id }, data: input });
    },
  };
}
