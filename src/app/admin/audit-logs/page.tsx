// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { AdminShell, ForbiddenAdminPanel } from "@/components/AdminShell";
import { AuditLogsViewer } from "@/components/admin/AuditLogsViewer";
import { loadAuditLogsData } from "@/lib/admin/admin-queries";
import { requireAdminPageActor } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const actor = await requireAdminPageActor();
  if (!actor) {
    return <ForbiddenAdminPanel />;
  }

  const logs = await loadAuditLogsData({});

  return (
    <AdminShell
      title="บันทึกตรวจสอบการแก้ไขข้อมูล (Audit Log)"
      actorName={actor.displayName}
      activePath="/admin/audit-logs"
    >
      <AuditLogsViewer initialLogs={logs} />
    </AdminShell>
  );
}
