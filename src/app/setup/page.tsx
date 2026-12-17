// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { notFound } from "next/navigation";
import { SetupWizardForm } from "@/components/SetupWizardForm";
import { resolveSetupState } from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { resolveLineCallbackUrl } from "@/lib/http/origin";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const env = getEnv();
  const setupState = resolveSetupState(
    await createPrismaSystemConfigRepo(getDb()).findConfig(),
    env,
  );

  // Permanently return 404 after initial setup so no attacker can re-open or hijack setup.
  if (setupState.setupCompleted) {
    notFound();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-12">
      <SetupWizardForm
        hasActiveSetupToken={setupState.hasActiveSetupToken}
        callbackUrl={resolveLineCallbackUrl(env.APP_DOMAIN)}
      />
    </main>
  );
}
