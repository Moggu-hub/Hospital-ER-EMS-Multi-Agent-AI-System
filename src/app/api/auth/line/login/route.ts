// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextRequest, NextResponse } from "next/server";
import { buildLineAuthorizeUrl } from "@/lib/auth/line-oauth";
import {
  buildOAuthStateCookieOptions,
  OAUTH_STATE_COOKIE_NAME,
} from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { resolvePublicOrigin } from "@/lib/http/origin";
import { generateRandomToken } from "@/lib/security/crypto";

export async function GET(request: NextRequest) {
  const env = getEnv();
  const state = generateRandomToken(24);
  const redirectUri = `${resolvePublicOrigin(request)}/api/auth/line/callback`;
  const authorizeUrl = buildLineAuthorizeUrl({
    channelId: env.LINE_LOGIN_CHANNEL_ID,
    redirectUri,
    state,
  });

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(
    OAUTH_STATE_COOKIE_NAME,
    state,
    buildOAuthStateCookieOptions(process.env.NODE_ENV === "production"),
  );
  return response;
}
