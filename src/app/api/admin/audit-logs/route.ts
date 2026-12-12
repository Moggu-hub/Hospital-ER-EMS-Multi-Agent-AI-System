// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextRequest, NextResponse } from "next/server";
import { loadAuditLogsData } from "@/lib/admin/admin-queries";
import { handleAdminRouteError } from "@/lib/http/admin-route";
import { requireSuperAdmin } from "@/lib/rbac";

export async function GET(request: NextRequest) {
  try {
    await requireSuperAdmin();
    const query = request.nextUrl.searchParams.get("q") ?? undefined;
    const tableName = request.nextUrl.searchParams.get("tableName") ?? undefined;
    const logs = await loadAuditLogsData({ query, tableName });
    return NextResponse.json({ logs });
  } catch (error) {
    return handleAdminRouteError(error);
  }
}
