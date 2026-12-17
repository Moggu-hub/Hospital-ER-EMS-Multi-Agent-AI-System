// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import type { NextRequest } from "next/server";

export function normalizeDomainHost(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
}

export function resolveLineCallbackUrl(appDomain?: string): string {
  const host = appDomain ? normalizeDomainHost(appDomain) : "";
  return host
    ? `https://${host}/api/auth/line/callback`
    : "https://<APP_DOMAIN>/api/auth/line/callback";
}

export function resolveSetupPageUrl(appDomain?: string): string {
  const host = appDomain ? normalizeDomainHost(appDomain) : "";
  return host ? `https://${host}/setup` : "https://<APP_DOMAIN>/setup";
}

export function resolvePublicOrigin(request: NextRequest): string {
  const configuredDomain = process.env.APP_DOMAIN?.trim();
  if (process.env.NODE_ENV === "production" && configuredDomain) {
    const normalizedHost = normalizeDomainHost(configuredDomain);
    if (normalizedHost.length > 0) {
      return `https://${normalizedHost}`;
    }
  }
  return new URL(request.url).origin;
}
