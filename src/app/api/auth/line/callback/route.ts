// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  createPrismaAuthUserRepo,
  handleLineCallback,
  LineOAuthError,
} from "@/lib/auth/line-oauth";
import {
  buildSessionCookieOptions,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth/session";
import {
  loadRuntimeSystemConfig,
  SystemConfigError,
} from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { resolvePublicOrigin } from "@/lib/http/origin";

export async function GET(request: NextRequest) {
  try {
    const env = getEnv();
    const db = getDb();
    const runtime = await loadRuntimeSystemConfig(
      createPrismaSystemConfigRepo(db),
      env,
    );
    const origin = resolvePublicOrigin(request);
    const cookieStore = await cookies();
    const expectedState = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;

    const user = await handleLineCallback({
      code: request.nextUrl.searchParams.get("code"),
      returnedState: request.nextUrl.searchParams.get("state"),
      expectedState,
      redirectUri: `${origin}/api/auth/line/callback`,
      channelId: runtime.lineLoginChannelId,
      channelSecret: runtime.lineLoginChannelSecret,
      superAdminLineUserId: runtime.superAdminLineUserId,
      repo: createPrismaAuthUserRepo(db),
    });

    const signedSession = signSessionToken(
      { userId: user.id, lineUserId: user.lineUserId },
      env.SESSION_SECRET,
    );

    const destination =
      user.status !== "ACTIVE"
        ? "/pending"
        : user.role === "SUPER_ADMIN"
          ? "/admin/users"
          : "/";

    const isProd = process.env.NODE_ENV === "production";
    const response = NextResponse.redirect(`${origin}${destination}`);
    response.cookies.set(SESSION_COOKIE_NAME, signedSession, buildSessionCookieOptions(isProd));
    response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    return response;
  } catch (error) {
    if (error instanceof LineOAuthError || error instanceof SystemConfigError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode },
      );
    }
    throw error;
  }
}
