// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextRequest, NextResponse } from "next/server";
import {
  completeInitialSetup,
  resolveSetupState,
  SystemConfigError,
} from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { extractClientIp } from "@/lib/http/admin-route";
import { resolvePublicOrigin } from "@/lib/http/origin";
import { setupRateLimiter } from "@/lib/security/rate-limit";
import { initialSetupSchema } from "@/lib/validation/system-config";

export async function GET(request: NextRequest) {
  const env = getEnv();
  const repo = createPrismaSystemConfigRepo(getDb());
  const setupState = resolveSetupState(await repo.findConfig(), env);

  // Return 404 permanently once setup is completed so no state leaks publicly.
  if (setupState.setupCompleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    setupRequired: true,
    hasActiveSetupToken: setupState.hasActiveSetupToken,
    callbackUrl: `${resolvePublicOrigin(request)}/api/auth/line/callback`,
  });
}

export async function POST(request: NextRequest) {
  const env = getEnv();
  const repo = createPrismaSystemConfigRepo(getDb());
  const setupState = resolveSetupState(await repo.findConfig(), env);

  if (setupState.setupCompleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const clientIp = extractClientIp(request) ?? "unknown";
  const rateStatus = setupRateLimiter.isBlocked(clientIp);
  if (rateStatus.blocked) {
    return NextResponse.json(
      {
        error: "Too many invalid setup attempts. Please wait before retrying.",
        code: "RATE_LIMIT_EXCEEDED",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateStatus.retryAfterSec) },
      },
    );
  }

  const body = (await request.json().catch(() => null)) as unknown;
  const parsed = initialSetupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid setup payload.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const settings = await completeInitialSetup(repo, {
      input: parsed.data,
      env,
      ipAddress: extractClientIp(request),
    });
    setupRateLimiter.reset(clientIp);
    return NextResponse.json({ configured: true, settings }, { status: 201 });
  } catch (error) {
    if (error instanceof SystemConfigError) {
      if (error.statusCode === 401 || error.statusCode === 403) {
        setupRateLimiter.recordFailure(clientIp);
      }
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode },
      );
    }
    throw error;
  }
}
