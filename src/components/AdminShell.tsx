// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/LogoutButton";

const ADMIN_NAV_ITEMS = [
  { href: "/admin/users", label: "ผู้ใช้งาน & สิทธิ์" },
  { href: "/admin/agents", label: "Agents & LINE OA" },
  { href: "/admin/budget", label: "งบประมาณ AI" },
  { href: "/admin/settings", label: "ตั้งค่าระบบ & API Keys" },
  { href: "/admin/audit-logs", label: "บันทึก Audit Log" },
] as const;

export function AdminShell({
  title,
  actorName,
  activePath,
  children,
}: {
  title: string;
  actorName: string;
  activePath: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div>
            <Link
              href="/"
              className="text-xs font-semibold uppercase tracking-wider text-emerald-700"
            >
              ER/EMS Multi-Agent AI
            </Link>
            <h1 className="text-lg font-bold text-slate-900">{title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              SUPER_ADMIN: {actorName}
            </span>
            <LogoutButton />
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6">
          {ADMIN_NAV_ITEMS.map((item) => {
            const isActive = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={
                  isActive
                    ? "whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white"
                    : "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
                }
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

export function ForbiddenAdminPanel() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-rose-600">403 Forbidden</p>
        <h1 className="mt-2 text-xl font-bold text-slate-900">
          จำกัดสิทธิ์เฉพาะผู้ดูแลระบบสูงสุด
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          บัญชีของคุณไม่มีสิทธิ์เข้าถึงส่วนตั้งค่าระบบ กรุณาติดต่อผู้ดูแลระบบโรงพยาบาล
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          >
            กลับหน้าหลัก
          </Link>
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
