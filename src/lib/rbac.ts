// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { NextResponse } from "next/server";
import type { UserRole, UserStatus } from "@/generated/prisma/client";
import { loadActorFromSessionCookie } from "@/lib/auth/request-auth";

export type AgentAction = "READ" | "EDIT_DB" | "EXPORT_DB";

export interface AgentScopeGrant {
  agentId: string;
  canEditDb: boolean;
  canExportDb: boolean;
}

export interface AuthenticatedActor {
  id: string;
  lineUserId: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  scopes: readonly AgentScopeGrant[];
}

export type AuthErrorCode =
  | "UNAUTHENTICATED"
  | "ACCOUNT_PENDING"
  | "ACCOUNT_SUSPENDED"
  | "FORBIDDEN";

export class AuthError extends Error {
  readonly statusCode: number;
  readonly code: AuthErrorCode;

  constructor(statusCode: number, code: AuthErrorCode, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function assertActiveUser(
  actor: AuthenticatedActor | null,
): AuthenticatedActor {
  if (!actor) {
    throw new AuthError(401, "UNAUTHENTICATED", "Authentication required.");
  }
  if (actor.status === "PENDING") {
    throw new AuthError(
      403,
      "ACCOUNT_PENDING",
      "Account is pending SUPER_ADMIN approval.",
    );
  }
  if (actor.status === "SUSPENDED") {
    throw new AuthError(403, "ACCOUNT_SUSPENDED", "Account is suspended.");
  }
  return actor;
}

export function assertSuperAdmin(
  actor: AuthenticatedActor | null,
): AuthenticatedActor {
  const active = assertActiveUser(actor);
  if (active.role !== "SUPER_ADMIN") {
    throw new AuthError(403, "FORBIDDEN", "Forbidden: SUPER_ADMIN required.");
  }
  return active;
}

export function assertAgentAccess(
  actor: AuthenticatedActor | null,
  agentId: string,
  action: AgentAction,
): AuthenticatedActor {
  const active = assertActiveUser(actor);
  if (active.role === "SUPER_ADMIN") {
    return active;
  }

  const scope = active.scopes.find((item) => item.agentId === agentId);
  if (!scope) {
    throw new AuthError(
      403,
      "FORBIDDEN",
      "Forbidden: user is not scoped to this agent.",
    );
  }

  if (action === "READ") {
    return active;
  }

  // Defense in depth: USER role is strictly read-only regardless of stale scope flags.
  if (active.role !== "ADMIN_WHITELIST") {
    throw new AuthError(
      403,
      "FORBIDDEN",
      "Forbidden: read-only role cannot edit or export.",
    );
  }
  if (action === "EDIT_DB" && !scope.canEditDb) {
    throw new AuthError(403, "FORBIDDEN", "Forbidden: DB edit not permitted.");
  }
  if (action === "EXPORT_DB" && !scope.canExportDb) {
    throw new AuthError(
      403,
      "FORBIDDEN",
      "Forbidden: DB export not permitted.",
    );
  }

  return active;
}

export async function requireSuperAdmin(
  actorLoader: () => Promise<AuthenticatedActor | null> = () =>
    loadActorFromSessionCookie(),
): Promise<AuthenticatedActor> {
  const actor = await actorLoader();
  return assertSuperAdmin(actor);
}

export async function requireAgentAccess(
  agentId: string,
  action: AgentAction,
  actorLoader: () => Promise<AuthenticatedActor | null> = () =>
    loadActorFromSessionCookie(),
): Promise<AuthenticatedActor> {
  const actor = await actorLoader();
  return assertAgentAccess(actor, agentId, action);
}

export function toAuthErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode },
    );
  }
  return null;
}
