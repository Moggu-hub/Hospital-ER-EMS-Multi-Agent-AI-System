// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import type { NextRequest } from "next/server";

export function resolvePublicOrigin(request: NextRequest): string {
  const configuredDomain = process.env.APP_DOMAIN?.trim();
  if (process.env.NODE_ENV === "production" && configuredDomain) {
    return `https://${configuredDomain}`;
  }
  return new URL(request.url).origin;
}
