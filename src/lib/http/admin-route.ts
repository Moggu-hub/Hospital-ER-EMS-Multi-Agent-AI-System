// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import { AdminOperationError } from "@/lib/admin/admin-service";
import { SystemConfigError } from "@/lib/config/system-config";
import { toAuthErrorResponse } from "@/lib/rbac";

export function extractClientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? null;
  }
  return request.headers.get("x-real-ip");
}

export function handleAdminRouteError(error: unknown): NextResponse {
  const authResponse = toAuthErrorResponse(error);
  if (authResponse) {
    return authResponse;
  }
  if (error instanceof AdminOperationError || error instanceof SystemConfigError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode },
    );
  }
  throw error;
}
