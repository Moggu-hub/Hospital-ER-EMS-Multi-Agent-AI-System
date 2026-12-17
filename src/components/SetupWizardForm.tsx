// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

"use client";

import Link from "next/link";
import { useState } from "react";

interface SetupCompletedView {
  lineLoginChannelId: string;
  maskedLineLoginSecret: string;
  superAdminLineUserId: string;
  maskedGeminiApiKey: string;
  budgetSoftLimitThb: number;
  budgetHardLimitThb: number;
}

export function SetupWizardForm({
  hasActiveSetupToken,
  callbackUrl,
}: {
  hasActiveSetupToken: boolean;
  callbackUrl: string;
}) {
  const [setupToken, setSetupToken] = useState("");
  const [lineLoginChannelId, setLineLoginChannelId] = useState("");
  const [lineLoginChannelSecret, setLineLoginChannelSecret] = useState("");
  const [superAdminLineUserId, setSuperAdminLineUserId] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [budgetSoftLimitThb, setBudgetSoftLimitThb] = useState("1200");
  const [budgetHardLimitThb, setBudgetHardLimitThb] = useState("2000");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completed, setCompleted] = useState<SetupCompletedView | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          setupToken,
          lineLoginChannelId,
          lineLoginChannelSecret,
          superAdminLineUserId,
          geminiApiKey,
          budgetSoftLimitThb: Number(budgetSoftLimitThb),
          budgetHardLimitThb: Number(budgetHardLimitThb),
        }),
      });
      const payload = (await response.json()) as {
        configured?: boolean;
        settings?: SetupCompletedView;
        error?: string;
      };
      if (!response.ok || !payload.settings) {
        setErrorMessage(payload.error ?? "บันทึกการตั้งค่าเริ่มต้นไม่สำเร็จ");
        return;
      }
      setCompleted(payload.settings);
      setSetupToken("");
      setLineLoginChannelSecret("");
      setGeminiApiKey("");
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSubmitting(false);
    }
  }

  if (completed) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Setup Completed & Permanently Locked
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          ตั้งค่าระบบเริ่มต้นสำเร็จแล้ว
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          ระบบเข้ารหัสความลับทั้งหมดด้วย AES-256-GCM และปิดหน้า /setup ถาวรเรียบร้อยแล้ว
          หากต้องการแก้ไขคีย์หรือปรับงบประมาณในอนาคต สามารถจัดการได้ที่เมนู /admin/settings หลังเข้าสู่ระบบ
        </p>

        <dl className="mt-6 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-600">LINE Login Channel ID:</dt>
            <dd className="font-mono font-semibold text-slate-900">
              {completed.lineLoginChannelId}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-600">LINE Login Secret:</dt>
            <dd className="font-mono text-slate-800">{completed.maskedLineLoginSecret}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-600">Super Admin LINE User ID:</dt>
            <dd className="font-mono text-slate-800">{completed.superAdminLineUserId}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-600">Gemini API Key:</dt>
            <dd className="font-mono text-slate-800">{completed.maskedGeminiApiKey}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-600">งบประมาณ AI (Soft / Hard):</dt>
            <dd className="font-semibold text-slate-900">
              {completed.budgetSoftLimitThb.toLocaleString()} /{" "}
              {completed.budgetHardLimitThb.toLocaleString()} บาท
            </dd>
          </div>
        </dl>

        <Link
          href="/login"
          className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#06C755] px-5 py-3 text-sm font-semibold text-white hover:bg-[#05b34c]"
        >
          ไปหน้าเข้าสู่ระบบด้วย LINE Login
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
        Hospital ER/EMS AI — First-Run Setup
      </p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">
        ตั้งค่าความลับระบบครั้งแรก
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        กรอกรหัส Setup Token แบบใช้ครั้งเดียวที่ได้จาก VPS เพื่อเข้ารหัสคีย์ของโรงพยาบาลลงฐานข้อมูลอย่างปลอดภัย (หลังบันทึกแล้วหน้านี้จะปิดตายถาวร)
      </p>

      {!hasActiveSetupToken ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold">
            ยังไม่มี Setup Token ที่ใช้งานได้ หรือ Token หมดอายุแล้ว
          </p>
          <p className="mt-1">
            กรุณาออกรหัสใหม่บน VPS ด้วยคำสั่ง:
          </p>
          <code className="mt-2 block rounded bg-amber-100 px-2.5 py-1.5 font-mono text-[11px] text-amber-950">
            docker compose --profile tools run --rm migrate npm run setup:token
          </code>
        </div>
      ) : null}

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
        <p className="font-semibold text-slate-900">
          Callback URL สำหรับใส่ใน LINE Login Channel:
        </p>
        <code className="mt-1 block break-all rounded bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800 border border-slate-200">
          {callbackUrl}
        </code>
      </div>

      {errorMessage ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            One-Time Setup Token (จากหน้าจอ migrate บน VPS)
          </label>
          <input
            type="password"
            required
            value={setupToken}
            onChange={(e) => setSetupToken(e.target.value)}
            placeholder="วาง Setup Token ที่นี่"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              LINE Login Channel ID
            </label>
            <input
              type="text"
              required
              value={lineLoginChannelId}
              onChange={(e) => setLineLoginChannelId(e.target.value)}
              placeholder="เช่น 2000000000"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              LINE Login Channel Secret
            </label>
            <input
              type="password"
              required
              value={lineLoginChannelSecret}
              onChange={(e) => setLineLoginChannelSecret(e.target.value)}
              placeholder="Channel Secret จาก LINE Console"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Super Admin LINE User ID (ต้องขึ้นต้นด้วย U...)
          </label>
          <input
            type="text"
            required
            value={superAdminLineUserId}
            onChange={(e) => setSuperAdminLineUserId(e.target.value)}
            placeholder="U1234567890abcdef1234567890abcdef"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            ดูได้จาก LINE Developers Console &gt; Basic settings &gt; Your user ID (ไม่ใช่ LINE ID ที่ใช้แอดเพื่อน)
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Google Gemini API Key (Paid Tier เท่านั้น)
          </label>
          <input
            type="password"
            required
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="Paid-tier Gemini API Key"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Soft Alert Budget (บาท/เดือน)
            </label>
            <input
              type="number"
              min={1}
              required
              value={budgetSoftLimitThb}
              onChange={(e) => setBudgetSoftLimitThb(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Hard Limit Budget (บาท/เดือน)
            </label>
            <input
              type="number"
              min={1}
              required
              value={budgetHardLimitThb}
              onChange={(e) => setBudgetHardLimitThb(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? "กำลังเข้ารหัสและบันทึก..." : "บันทึกการตั้งค่าและล็อกหน้าติดตั้ง"}
        </button>
      </form>
    </div>
  );
}
