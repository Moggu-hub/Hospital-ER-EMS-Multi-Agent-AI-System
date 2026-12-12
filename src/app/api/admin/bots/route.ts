// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import {
  createLineBotAdmin,
  createPrismaAdminRepo,
  toMaskedBotView,
} from "@/lib/admin/admin-service";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { extractClientIp, handleAdminRouteError } from "@/lib/http/admin-route";
import { requireSuperAdmin } from "@/lib/rbac";
import { createBotSchema } from "@/lib/validation/admin";

export async function GET() {
  try {
    await requireSuperAdmin();
    const env = getEnv();
    const records = await getDb().lineBot.findMany({
      orderBy: { createdAt: "asc" },
    });
    const bots = records.map((bot) =>
      toMaskedBotView(bot, env.APP_ENCRYPTION_KEY),
    );
    return NextResponse.json({ bots });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = createBotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid LINE bot payload.", details: parsed.error.issues },
        { status: 400 },
      );
    }

    const env = getEnv();
    const bot = await createLineBotAdmin(createPrismaAdminRepo(getDb()), {
      actor,
      encryptionKeyHex: env.APP_ENCRYPTION_KEY,
      input: parsed.data,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json({ bot }, { status: 201 });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}
