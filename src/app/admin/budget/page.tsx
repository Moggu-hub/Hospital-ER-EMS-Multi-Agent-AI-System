// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { AdminShell, ForbiddenAdminPanel } from "@/components/AdminShell";
import { loadBudgetDashboardData } from "@/lib/admin/admin-queries";
import { requireAdminPageActor } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

export default async function AdminBudgetPage() {
  const actor = await requireAdminPageActor();
  if (!actor) {
    return <ForbiddenAdminPanel />;
  }

  const budget = await loadBudgetDashboardData();
  const hardPct = Math.min(
    100,
    Math.round((budget.totalSpendThb / budget.hardLimitThb) * 100),
  );
  const softPct = Math.min(
    100,
    Math.round((budget.softLimitThb / budget.hardLimitThb) * 100),
  );

  return (
    <AdminShell
      title="ควบคุมงบประมาณ Gemini API รายเดือน"
      actorName={actor.displayName}
      activePath="/admin/budget"
    >
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-slate-600">ค่าใช้จ่ายสะสมเดือนปัจจุบัน (THB)</p>
              <p className="mt-1 text-3xl font-bold text-slate-900">
                {budget.totalSpendThb.toFixed(2)} บาท
              </p>
            </div>
            <div className="text-right text-xs text-slate-600">
              <p>Soft Alert: {budget.softLimitThb.toLocaleString()} บาท</p>
              <p>Hard Limit: {budget.hardLimitThb.toLocaleString()} บาท</p>
            </div>
          </div>

          <div className="relative mt-4 h-4 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={
                budget.hardLimitExceeded
                  ? "h-full bg-rose-600"
                  : budget.softAlertTriggered
                    ? "h-full bg-amber-500"
                    : "h-full bg-emerald-600"
              }
              style={{ width: `${hardPct}%` }}
            />
            <div
              className="absolute inset-y-0 w-0.5 bg-slate-900/60"
              style={{ left: `${softPct}%` }}
              title="Soft Alert Threshold"
            />
          </div>

          <p className="mt-3 text-xs text-slate-600">
            {budget.hardLimitExceeded
              ? "เกิน Hard Limit แล้ว: ระบบระงับงานเบื้องหลังอัตโนมัติ (SUPER_ADMIN ยังใช้งานได้)"
              : budget.softAlertTriggered
                ? `ถึงเกณฑ์แจ้งเตือน Soft Alert (${budget.softLimitThb.toLocaleString()} บาท): กรุณาตรวจสอบปริมาณการใช้งาน`
                : "สถานะปกติ: ยังอยู่ในกรอบงบประมาณรายเดือน"}
          </p>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">แยกตาม Agent</h2>
            <div className="mt-3 space-y-2 text-sm">
              {budget.byAgent.length === 0 ? (
                <p className="text-slate-500">ยังไม่มีการใช้งานในเดือนนี้</p>
              ) : (
                budget.byAgent.map((row) => (
                  <div
                    key={row.agentId}
                    className="flex items-center justify-between border-b border-slate-100 pb-2"
                  >
                    <span>{row.agentLabel}</span>
                    <span className="font-semibold">
                      {row.estimatedCostThb.toFixed(4)} บาท
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">แยกตามรุ่นโมเดล</h2>
            <div className="mt-3 space-y-2 text-sm">
              {budget.byModel.length === 0 ? (
                <p className="text-slate-500">ยังไม่มีการใช้งานในเดือนนี้</p>
              ) : (
                budget.byModel.map((row) => (
                  <div
                    key={row.modelName}
                    className="flex items-center justify-between border-b border-slate-100 pb-2"
                  >
                    <span className="font-mono text-xs">{row.modelName}</span>
                    <span className="font-semibold">
                      {row.estimatedCostThb.toFixed(4)} บาท
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
