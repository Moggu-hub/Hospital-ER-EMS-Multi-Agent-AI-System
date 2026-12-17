// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import {
  formatOneTimeSetupBanner,
  issueOneTimeSetupToken,
} from "../src/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "../src/lib/config/system-config-repo";
import { getDb } from "../src/lib/db";
import { hasCompleteProcessEnvExternalSecrets } from "../src/lib/env";

async function main(): Promise<void> {
  const db = getDb();
  const result = await issueOneTimeSetupToken(createPrismaSystemConfigRepo(db), {
    hasEnvExternalSecrets: hasCompleteProcessEnvExternalSecrets(),
  });

  if (result.status === "already_completed") {
    console.error(
      "Setup is already completed and locked. Manage keys via /admin/settings instead.",
    );
    process.exitCode = 1;
    return;
  }

  if (result.status === "env_configured") {
    console.error(
      "External secrets are already provided via .env. Web setup wizard is locked.",
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    formatOneTimeSetupBanner(
      result.rawToken,
      result.expiresAt,
      process.env.APP_DOMAIN,
    ),
  );
}

main()
  .catch((error: unknown) => {
    console.error("Failed to generate setup token:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await getDb().$disconnect();
  });
