// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import {
  getMaskedSystemSettings,
  updateSystemSettingsAdmin,
} from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { extractClientIp, handleAdminRouteError } from "@/lib/http/admin-route";
import { requireSuperAdmin } from "@/lib/rbac";
import { updateSystemSettingsSchema } from "@/lib/validation/system-config";

export async function GET() {
  try {
    await requireSuperAdmin();
    const settings = await getMaskedSystemSettings(
      createPrismaSystemConfigRepo(getDb()),
      getEnv(),
    );
    return NextResponse.json({ settings });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = updateSystemSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid system settings payload.", details: parsed.error.issues },
        { status: 400 },
      );
    }

    const settings = await updateSystemSettingsAdmin(
      createPrismaSystemConfigRepo(getDb()),
      {
        actor,
        env: getEnv(),
        input: parsed.data,
        ipAddress: extractClientIp(request),
      },
    );
    return NextResponse.json({ settings });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}
