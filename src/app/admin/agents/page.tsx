// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { AdminShell, ForbiddenAdminPanel } from "@/components/AdminShell";
import { AgentsManager } from "@/components/admin/AgentsManager";
import { loadAgentsPageData } from "@/lib/admin/admin-queries";
import { requireAdminPageActor } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

export default async function AdminAgentsPage() {
  const actor = await requireAdminPageActor();
  if (!actor) {
    return <ForbiddenAdminPanel />;
  }

  const data = await loadAgentsPageData();

  return (
    <AdminShell
      title="จัดการ Logical Sub-Agents, LINE OA & PDPA Lanes"
      actorName={actor.displayName}
      activePath="/admin/agents"
    >
      <AgentsManager
        initialAgents={data.agents}
        initialBots={data.bots}
        initialGroups={data.groups}
      />
    </AdminShell>
  );
}
