// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { z } from "zod";
import { GEMINI_ALLOWED_MODELS } from "@/lib/ai/pricing";

export const userScopeInputSchema = z.object({
  agentId: z.string().trim().min(1),
  canEditDb: z.boolean(),
  canExportDb: z.boolean(),
});

export const updateUserAdminSchema = z.object({
  role: z.enum(["SUPER_ADMIN", "ADMIN_WHITELIST", "USER"]),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]),
  scopes: z.array(userScopeInputSchema).max(50),
});

export const createAgentSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens"),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  systemPrompt: z.string().trim().min(10).max(8000),
  defaultModel: z.enum(GEMINI_ALLOWED_MODELS),
  isActive: z.boolean().default(true),
  isMaster: z.boolean().default(false),
});

export const updateAgentSchema = createAgentSchema.omit({ slug: true }).partial();

export const createBotSchema = z.object({
  botSlug: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, "Bot slug must contain lowercase letters, numbers, or hyphens"),
  name: z.string().trim().min(1).max(120),
  channelId: z.string().trim().min(1).max(64),
  channelSecret: z.string().trim().min(8).max(256),
  accessToken: z.string().trim().min(16).max(512),
  agentId: z.string().trim().min(1),
  isMasterBot: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const updateBotSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  channelId: z.string().trim().min(1).max(64).optional(),
  channelSecret: z.string().trim().min(8).max(256).optional(),
  accessToken: z.string().trim().min(16).max(512).optional(),
  agentId: z.string().trim().min(1).optional(),
  isMasterBot: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const updateGroupSchema = z.object({
  groupName: z.string().trim().min(1).max(160).optional(),
  agentId: z.string().trim().min(1).optional(),
  pdpaLane: z.enum(["LANE_A_STANDARD", "LANE_B_STRICT_PHI"]).optional(),
  isActive: z.boolean().optional(),
});
