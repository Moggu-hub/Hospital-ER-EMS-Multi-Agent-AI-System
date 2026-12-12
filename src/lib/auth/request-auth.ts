// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { cookies } from "next/headers";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import type { AuthenticatedActor } from "@/lib/rbac";

export async function loadActorFromSessionCookie(
  db: PrismaClient = getDb(),
): Promise<AuthenticatedActor | null> {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawCookie) {
    return null;
  }

  const { SESSION_SECRET } = getEnv();
  const session = verifySessionToken(rawCookie, SESSION_SECRET);
  if (!session) {
    return null;
  }

  // Always re-load user role, status, and scopes from PostgreSQL so revoked access takes effect immediately.
  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: {
      agentScopes: {
        select: {
          agentId: true,
          canEditDb: true,
          canExportDb: true,
        },
      },
    },
  });

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    lineUserId: user.lineUserId,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    scopes: user.agentScopes,
  };
}
