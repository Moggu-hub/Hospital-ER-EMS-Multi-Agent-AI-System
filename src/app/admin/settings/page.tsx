// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import Link from "next/link";
import { AdminShell, ForbiddenAdminPanel } from "@/components/AdminShell";
import { SystemSettingsManager } from "@/components/admin/SystemSettingsManager";
import { requireAdminPageActor } from "@/lib/auth/page-guard";
import {
  getMaskedSystemSettings,
  SystemConfigError,
  type MaskedSystemSettingsView,
} from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { resolveLineCallbackUrl } from "@/lib/http/origin";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const actor = await requireAdminPageActor();
  if (!actor) {
    return <ForbiddenAdminPanel />;
  }

  const env = getEnv();
  const callbackUrl = resolveLineCallbackUrl(env.APP_DOMAIN);

  let settings: MaskedSystemSettingsView | null = null;
  try {
    settings = await getMaskedSystemSettings(
      createPrismaSystemConfigRepo(getDb()),
      env,
    );
  } catch (error) {
    if (!(error instanceof SystemConfigError)) {
      throw error;
    }
  }

  return (
    <AdminShell
      title="ตั้งค่าระบบ & API Keys"
      actorName={actor.displayName}
      activePath="/admin/settings"
    >
      {!settings ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="text-base font-bold text-amber-900">
            ยังไม่ได้ตั้งค่าเริ่มต้นระบบ
          </h2>
          <p className="mt-1 text-sm text-amber-800">
            กรุณาตั้งค่าความลับระบบครั้งแรกผ่านหน้า Setup Wizard ก่อนใช้งาน
          </p>
          <Link
            href="/setup"
            className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          >
            ไปหน้า /setup
          </Link>
        </div>
      ) : (
        <SystemSettingsManager
          initialSettings={settings}
          callbackUrl={callbackUrl}
        />
      )}
    </AdminShell>
  );
}
