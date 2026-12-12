// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { redirect } from "next/navigation";
import { loadActorFromSessionCookie } from "@/lib/auth/request-auth";
import type { AuthenticatedActor } from "@/lib/rbac";

export async function requirePageActor(): Promise<AuthenticatedActor> {
  const actor = await loadActorFromSessionCookie();
  if (!actor) {
    redirect("/login");
  }
  if (actor.status !== "ACTIVE") {
    redirect("/pending");
  }
  return actor;
}

export async function requireAdminPageActor(): Promise<AuthenticatedActor | null> {
  const actor = await requirePageActor();
  if (actor.role !== "SUPER_ADMIN") {
    return null;
  }
  return actor;
}
