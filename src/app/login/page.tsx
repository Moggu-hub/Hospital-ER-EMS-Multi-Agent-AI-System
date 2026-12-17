// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import Link from "next/link";
import { DevLoginBox } from "@/components/DevLoginBox";
import { resolveSetupState } from "@/lib/config/system-config";
import { createPrismaSystemConfigRepo } from "@/lib/config/system-config-repo";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const showDevLogin = process.env.NODE_ENV !== "production";
  const env = getEnv();
  const setupState = resolveSetupState(
    await createPrismaSystemConfigRepo(getDb()).findConfig(),
    env,
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Hospital ER/EMS AI Portal
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          เข้าสู่ระบบด้วย LINE
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          ยืนยันตัวตนด้วยบัญชี LINE เพื่อเชื่อมโยงสิทธิ์ระหว่างแชทกลุ่มและเว็บแดชบอร์ด
        </p>

        {!setupState.setupCompleted ? (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left">
            <p className="text-sm font-semibold text-amber-900">
              ระบบยังไม่ได้ตั้งค่าเริ่มต้น (Initial Setup Required)
            </p>
            <p className="mt-1 text-xs text-amber-800">
              กรุณาให้เจ้าของระบบกรอกข้อมูล LINE Login, Super Admin LINE User ID และ Paid-Tier Gemini API Key ผ่านหน้าติดตั้งก่อนเริ่มใช้งาน
            </p>
            <Link
              href="/setup"
              className="mt-3 inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              ไปหน้าตั้งค่าระบบครั้งแรก (/setup)
            </Link>
          </div>
        ) : (
          <a
            href="/api/auth/line/login"
            className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#06C755] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#05b34c]"
          >
            เข้าสู่ระบบผ่าน LINE Login
          </a>
        )}

        <p className="mt-4 text-xs text-slate-500">
          ผู้ใช้งานใหม่จะต้องรอการอนุมัติสิทธิ์จากผู้ดูแลระบบก่อนเข้าถึงข้อมูลตามมาตรฐาน PDPA มาตรา 26
        </p>

        {showDevLogin ? <DevLoginBox /> : null}
      </div>
    </main>
  );
}
