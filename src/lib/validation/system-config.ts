// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { z } from "zod";

export const lineUserIdSchema = z
  .string()
  .trim()
  .regex(
    /^U[0-9a-fA-F]{16,64}$/,
    "LINE User ID must start with U followed by hex characters (e.g. U1234...).",
  );

export const initialSetupSchema = z
  .object({
    setupToken: z.string().trim().min(16, "One-time setup token is required.").max(256),
    lineLoginChannelId: z
      .string()
      .trim()
      .min(1, "LINE Login Channel ID is required.")
      .max(64),
    lineLoginChannelSecret: z
      .string()
      .trim()
      .min(8, "LINE Login Channel Secret is required.")
      .max(256),
    superAdminLineUserId: lineUserIdSchema,
    geminiApiKey: z
      .string()
      .trim()
      .min(10, "Paid-tier Gemini API Key is required.")
      .max(512),
    budgetSoftLimitThb: z.coerce.number().int().positive().max(1_000_000).default(1200),
    budgetHardLimitThb: z.coerce.number().int().positive().max(1_000_000).default(2000),
  })
  .refine((data) => data.budgetHardLimitThb >= data.budgetSoftLimitThb, {
    path: ["budgetHardLimitThb"],
    message: "Hard budget limit must be greater than or equal to soft limit.",
  });

export const updateSystemSettingsSchema = z
  .object({
    lineLoginChannelId: z.string().trim().min(1).max(64).optional(),
    lineLoginChannelSecret: z.string().trim().min(8).max(256).optional(),
    superAdminLineUserId: lineUserIdSchema.optional(),
    geminiApiKey: z.string().trim().min(10).max(512).optional(),
    budgetSoftLimitThb: z.coerce.number().int().positive().max(1_000_000).optional(),
    budgetHardLimitThb: z.coerce.number().int().positive().max(1_000_000).optional(),
  })
  .refine(
    (data) =>
      data.budgetSoftLimitThb === undefined ||
      data.budgetHardLimitThb === undefined ||
      data.budgetHardLimitThb >= data.budgetSoftLimitThb,
    {
      path: ["budgetHardLimitThb"],
      message: "Hard budget limit must be greater than or equal to soft limit.",
    },
  );

export type InitialSetupInput = z.infer<typeof initialSetupSchema>;
export type UpdateSystemSettingsInput = z.infer<typeof updateSystemSettingsSchema>;
