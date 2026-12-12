// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import {
  createAgentAdmin,
  createPrismaAdminRepo,
} from "@/lib/admin/admin-service";
import { getDb } from "@/lib/db";
import { extractClientIp, handleAdminRouteError } from "@/lib/http/admin-route";
import { requireSuperAdmin } from "@/lib/rbac";
import { createAgentSchema } from "@/lib/validation/admin";

export async function GET() {
  try {
    await requireSuperAdmin();
    const agents = await getDb().agentConfig.findMany({
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ agents });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireSuperAdmin();
    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = createAgentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid agent payload.", details: parsed.error.issues },
        { status: 400 },
      );
    }

    const agent = await createAgentAdmin(createPrismaAdminRepo(getDb()), {
      actor,
      input: parsed.data,
      ipAddress: extractClientIp(request),
    });

    return NextResponse.json({ agent }, { status: 201 });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}
