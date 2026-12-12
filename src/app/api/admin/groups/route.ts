// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { handleAdminRouteError } from "@/lib/http/admin-route";
import { requireSuperAdmin } from "@/lib/rbac";

export async function GET() {
  try {
    await requireSuperAdmin();
    const groups = await getDb().lineGroup.findMany({
      orderBy: [{ isActive: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ groups });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}
