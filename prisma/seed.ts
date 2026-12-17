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

const EMS_SYSTEM_PROMPT = [
  "คุณคือผู้ช่วย AI ประจำหน่วยกู้ชีพ (EMS) โรงพยาบาล ใช้ข้อมูลจากฐานข้อมูลและเอกสารที่ยืนยันแล้วเท่านั้น",
  "ทุกคำตอบต้องระบุแหล่งอ้างอิงที่ตรวจสอบได้ (เช่น file_name, page หรือ group_date) ห้ามเดาหรือสร้างข้อมูลเอง",
  "หากไม่พบข้อมูลที่รองรับในฐานข้อมูล ให้ตอบตามตรงว่าไม่พบข้อมูลดังกล่าวในระบบ",
].join(" ");

async function main(): Promise<void> {
  const db = getDb();

  await db.agentConfig.upsert({
    where: { slug: "ems" },
    update: {
      name: "EMS Operations Agent",
      description: "Emergency Medical Services dispatch, incident, resource, and knowledge assistant",
      systemPrompt: EMS_SYSTEM_PROMPT,
      defaultModel: "gemini-2.5-flash",
      isActive: true,
      isMaster: false,
    },
    create: {
      slug: "ems",
      name: "EMS Operations Agent",
      description: "Emergency Medical Services dispatch, incident, resource, and knowledge assistant",
      systemPrompt: EMS_SYSTEM_PROMPT,
      defaultModel: "gemini-2.5-flash",
      isActive: true,
      isMaster: false,
    },
  });

  const superAdminLineId = process.env.SUPER_ADMIN_LINE_USER_ID?.trim();
  if (superAdminLineId) {
    await db.user.upsert({
      where: { lineUserId: superAdminLineId },
      update: { role: "SUPER_ADMIN", status: "ACTIVE" },
      create: {
        lineUserId: superAdminLineId,
        displayName: "System Super Admin",
        role: "SUPER_ADMIN",
        status: "ACTIVE",
      },
    });
  }

  const tokenResult = await issueOneTimeSetupToken(
    createPrismaSystemConfigRepo(db),
    { hasEnvExternalSecrets: hasCompleteProcessEnvExternalSecrets() },
  );

  if (tokenResult.status === "issued") {
    console.log(
      formatOneTimeSetupBanner(
        tokenResult.rawToken,
        tokenResult.expiresAt,
        process.env.APP_DOMAIN,
      ),
    );
  } else if (tokenResult.status === "already_completed") {
    console.log("Initial setup already completed and locked.");
  } else {
    console.log("External secrets configured via environment; web setup wizard locked.");
  }

  console.log("Seed completed: EMS AgentConfig ready.");
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await getDb().$disconnect();
  });
