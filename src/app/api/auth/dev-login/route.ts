// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createPrismaAuthUserRepo,
  upsertAuthenticatedUser,
} from "@/lib/auth/line-oauth";
import {
  buildSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";

const devLoginSchema = z.object({
  lineUserId: z.string().trim().min(1).max(64),
  displayName: z.string().trim().min(1).max(120).optional(),
});

export async function POST(request: Request) {
  // Never expose mock authentication in production builds/deployments.
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as unknown;
  const parsed = devLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid dev-login payload." },
      { status: 400 },
    );
  }

  const env = getEnv();
  const user = await upsertAuthenticatedUser(createPrismaAuthUserRepo(getDb()), {
    profile: {
      lineUserId: parsed.data.lineUserId,
      displayName: parsed.data.displayName ?? `Dev (${parsed.data.lineUserId})`,
      pictureUrl: null,
    },
    superAdminLineUserId: env.SUPER_ADMIN_LINE_USER_ID,
  });

  const signedSession = signSessionToken(
    { userId: user.id, lineUserId: user.lineUserId },
    env.SESSION_SECRET,
  );

  const response = NextResponse.json({ user });
  response.cookies.set(
    SESSION_COOKIE_NAME,
    signedSession,
    buildSessionCookieOptions(false),
  );
  return response;
}
