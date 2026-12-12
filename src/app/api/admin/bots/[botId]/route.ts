// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import {
  createPrismaAdminRepo,
  updateLineBotAdmin,
} from "@/lib/admin/admin-service";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { extractClientIp, handleAdminRouteError } from "@/lib/http/admin-route";
import { requireSuperAdmin } from "@/lib/rbac";
import { updateBotSchema } from "@/lib/validation/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ botId: string }> },
) {
  try {
    const actor = await requireSuperAdmin();
    const { botId } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = updateBotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid LINE bot update payload.", details: parsed.error.issues },
        { status: 400 },
      );
    }

    const env = getEnv();
    const bot = await updateLineBotAdmin(createPrismaAdminRepo(getDb()), {
      actor,
      botId,
      encryptionKeyHex: env.APP_ENCRYPTION_KEY,
      input: parsed.data,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json({ bot });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}
