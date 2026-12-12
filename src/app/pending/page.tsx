// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { loadActorFromSessionCookie } from "@/lib/auth/request-auth";

export const dynamic = "force-dynamic";

export default async function PendingPage() {
  const actor = await loadActorFromSessionCookie();
  if (!actor) {
    redirect("/login");
  }
  if (actor.status === "ACTIVE") {
    redirect(actor.role === "SUPER_ADMIN" ? "/admin/users" : "/");
  }

  const isSuspended = actor.status === "SUSPENDED";

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-lg font-bold text-amber-700">
          !
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">
          {isSuspended
            ? "บัญชีของคุณถูกระงับการใช้งานชั่วคราว"
            : "รอผู้ดูแลระบบอนุมัติสิทธิ์การเข้าใช้งาน"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          สวัสดีคุณ {actor.displayName} ({actor.lineUserId})
        </p>
        <p className="mt-2 text-sm text-slate-600">
          {isSuspended
            ? "หากต้องการเปิดใช้งานอีกครั้ง กรุณาติดต่อแพทย์ผู้ดูแลระบบ (SUPER_ADMIN)"
            : "ระบบยังไม่เปิดให้เข้าถึงข้อมูลทางการแพทย์จนกว่าผู้ดูแลระบบจะอนุมัติและกำหนดขอบเขต Agent ให้เรียบร้อย"}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/pending"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            ตรวจสอบสถานะอีกครั้ง
          </Link>
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
