// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import {
  createPrismaAdminRepo,
  updateLineGroupAdmin,
} from "@/lib/admin/admin-service";
import { getDb } from "@/lib/db";
import { extractClientIp, handleAdminRouteError } from "@/lib/http/admin-route";
import { requireSuperAdmin } from "@/lib/rbac";
import { updateGroupSchema } from "@/lib/validation/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const actor = await requireSuperAdmin();
    const { groupId } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = updateGroupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid LINE group update payload.", details: parsed.error.issues },
        { status: 400 },
      );
    }

    const group = await updateLineGroupAdmin(createPrismaAdminRepo(getDb()), {
      actor,
      groupId,
      input: parsed.data,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json({ group });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}
