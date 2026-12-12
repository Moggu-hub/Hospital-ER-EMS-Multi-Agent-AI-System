// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAgentAccess, toAuthErrorResponse } from "@/lib/rbac";

const actionSchema = z.object({
  action: z.enum(["READ", "EDIT_DB", "EXPORT_DB"]),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ agentId: string }> },
) {
  try {
    const { agentId } = await context.params;
    const actor = await requireAgentAccess(agentId, "READ");
    return NextResponse.json({ allowed: true, actorId: actor.id, agentId });
  } catch (error) {
    const handled = toAuthErrorResponse(error);
    if (handled) {
      return handled;
    }
    throw error;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ agentId: string }> },
) {
  try {
    const { agentId } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid action requested." },
        { status: 400 },
      );
    }

    const actor = await requireAgentAccess(agentId, parsed.data.action);
    return NextResponse.json({
      allowed: true,
      actorId: actor.id,
      agentId,
      action: parsed.data.action,
    });
  } catch (error) {
    const handled = toAuthErrorResponse(error);
    if (handled) {
      return handled;
    }
    throw error;
  }
}
