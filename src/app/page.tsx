// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const actor = await requirePageActor();
  const agents =
    actor.role === "SUPER_ADMIN"
      ? await getDb().agentConfig.findMany({
          orderBy: { createdAt: "asc" },
          select: { id: true, slug: true, name: true, defaultModel: true, isActive: true },
        })
      : await getDb().agentConfig.findMany({
          where: { id: { in: actor.scopes.map((s) => s.agentId) } },
          orderBy: { createdAt: "asc" },
          select: { id: true, slug: true, name: true, defaultModel: true, isActive: true },
        });

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Hospital ER/EMS AI System
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            ยินดีต้อนรับ, {actor.displayName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            บทบาท: <span className="font-semibold">{actor.role}</span> | สถานะ:{" "}
            <span className="font-semibold text-emerald-700">{actor.status}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          {actor.role === "SUPER_ADMIN" ? (
            <Link
              href="/admin/users"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              แผงควบคุมผู้ดูแลระบบ
            </Link>
          ) : null}
          <LogoutButton />
        </div>
      </header>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          ขอบเขต Agent ที่คุณได้รับสิทธิ์
        </h2>
        {agents.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            ยังไม่มี Agent ในขอบเขตของคุณ กรุณาให้ผู้ดูแลระบบกำหนดสิทธิ์ Agent
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">{agent.name}</h3>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                    {agent.slug}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Model: {agent.defaultModel} |{" "}
                  {agent.isActive ? "เปิดใช้งาน" : "ปิดชั่วคราว"}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
