// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { z } from "zod";

const envSchema = z
  .object({
    DATABASE_URL: z
      .string()
      .trim()
      .refine(
        (value) =>
          value.startsWith("postgresql://") || value.startsWith("postgres://"),
        { message: "must be a PostgreSQL connection URL" },
      ),
    APP_ENCRYPTION_KEY: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{64}$/, "must be a 64-character hex key (32 bytes)"),
    SESSION_SECRET: z
      .string()
      .trim()
      .min(32, "must be at least 32 characters"),
    LINE_LOGIN_CHANNEL_ID: z.string().trim().min(1, "is required"),
    LINE_LOGIN_CHANNEL_SECRET: z.string().trim().min(1, "is required"),
    SUPER_ADMIN_LINE_USER_ID: z.string().trim().min(1, "is required"),
    GEMINI_API_KEY: z.string().trim().min(1, "is required"),
    BUDGET_SOFT_LIMIT_THB: z.coerce.number().positive().default(1200),
    BUDGET_HARD_LIMIT_THB: z.coerce.number().positive().default(2000),
    DOC_WORKER_URL: z.string().trim().url().default("http://doc-worker:8000"),
  })
  .refine(
    (data) => data.BUDGET_HARD_LIMIT_THB >= data.BUDGET_SOFT_LIMIT_THB,
    {
      path: ["BUDGET_HARD_LIMIT_THB"],
      message: "must be greater than or equal to BUDGET_SOFT_LIMIT_THB",
    },
  );

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(
  source: Record<string, string | undefined>,
): AppEnv {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

export function getEnv(): AppEnv {
  return parseEnv(process.env);
}
