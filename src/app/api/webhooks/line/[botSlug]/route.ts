// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import { resolveSetupState } from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import {
  createPrismaWebhookRepo,
  fetchLineMessageContent,
  LineWebhookError,
  processLineWebhook,
} from "@/lib/line/webhook-service";
import { MediaStorageError } from "@/lib/storage/media-storage";

export async function POST(
  request: Request,
  context: { params: Promise<{ botSlug: string }> },
) {
  try {
    const env = getEnv();
    const db = getDb();
    const setupState = resolveSetupState(
      await createPrismaSystemConfigRepo(db).findConfig(),
      env,
    );
    // Fail closed until first-run system configuration is completed.
    if (!setupState.setupCompleted) {
      return NextResponse.json(
        {
          error: "System initial setup has not been completed yet.",
          code: "SYSTEM_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const { botSlug } = await context.params;
    const rawBody = await request.text();
    const signatureHeader = request.headers.get("x-line-signature");

    const summary = await processLineWebhook({
      botSlug,
      rawBody,
      signatureHeader,
      encryptionKeyHex: env.APP_ENCRYPTION_KEY,
      repo: createPrismaWebhookRepo(db),
      contentFetcher: fetchLineMessageContent,
    });

    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    if (error instanceof LineWebhookError || error instanceof MediaStorageError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode },
      );
    }
    throw error;
  }
}
