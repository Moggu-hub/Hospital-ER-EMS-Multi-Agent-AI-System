// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

"use client";

import { useState } from "react";
import type { MaskedSystemSettingsView } from "@/lib/config/system-config";

export function SystemSettingsManager({
  initialSettings,
  callbackUrl,
}: {
  initialSettings: MaskedSystemSettingsView;
  callbackUrl: string;
}) {
  const [settings, setSettings] = useState<MaskedSystemSettingsView>(initialSettings);
  const [lineLoginChannelId, setLineLoginChannelId] = useState(
    initialSettings.lineLoginChannelId,
  );
  const [lineLoginChannelSecret, setLineLoginChannelSecret] = useState("");
  const [superAdminLineUserId, setSuperAdminLineUserId] = useState(
    initialSettings.superAdminLineUserId,
  );
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [budgetSoftLimitThb, setBudgetSoftLimitThb] = useState(
    String(initialSettings.budgetSoftLimitThb),
  );
  const [budgetHardLimitThb, setBudgetHardLimitThb] = useState(
    String(initialSettings.budgetHardLimitThb),
  );

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payloadBody: Record<string, unknown> = {
        lineLoginChannelId,
        superAdminLineUserId,
        budgetSoftLimitThb: Number(budgetSoftLimitThb),
        budgetHardLimitThb: Number(budgetHardLimitThb),
      };
      if (lineLoginChannelSecret.trim().length > 0) {
        payloadBody.lineLoginChannelSecret = lineLoginChannelSecret.trim();
      }
      if (geminiApiKey.trim().length > 0) {
        payloadBody.geminiApiKey = geminiApiKey.trim();
      }

      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payloadBody),
      });
      const payload = (await response.json()) as {
        settings?: MaskedSystemSettingsView;
        error?: string;
      };
      if (!response.ok || !payload.settings) {
        setFeedback({
          ok: false,
          text: payload.error ?? "บันทึกการตั้งค่าระบบไม่สำเร็จ",
        });
        return;
      }

      setSettings(payload.settings);
      setLineLoginChannelId(payload.settings.lineLoginChannelId);
      setSuperAdminLineUserId(payload.settings.superAdminLineUserId);
      setBudgetSoftLimitThb(String(payload.settings.budgetSoftLimitThb));
      setBudgetHardLimitThb(String(payload.settings.budgetHardLimitThb));
      setLineLoginChannelSecret("");
      setGeminiApiKey("");
      setFeedback({
        ok: true,
        text: "อัปเดตการตั้งค่า เข้ารหัส AES-256-GCM และบันทึก Audit Log เรียบร้อยแล้ว",
      });
    } catch {
      setFeedback({ ok: false, text: "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {feedback ? (
        <div
          className={
            feedback.ok
              ? "rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              : "rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          }
        >
          {feedback.text}
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              สถานะการเก็บความลับระบบ
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              ระบบจะแสดงเฉพาะค่าที่ปิดบัง (Masked) และไม่ส่งคีย์จริงกลับมายังเบราว์เซอร์
            </p>
          </div>
          <span
            className={
              settings.source === "database"
                ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"
                : "rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900"
            }
          >
            {settings.source === "database"
              ? "Encrypted DB (AES-256-GCM)"
              : ".env Fallback"}
          </span>
        </div>

        <dl className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">LINE Login Secret ปัจจุบัน</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900">
              {settings.maskedLineLoginSecret}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Gemini API Key ปัจจุบัน</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900">
              {settings.maskedGeminiApiKey}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-slate-500">LINE Login Callback URL</dt>
            <dd className="mt-0.5 break-all font-mono text-slate-800">{callbackUrl}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">
          แก้ไขการตั้งค่า & หมุนเปลี่ยน API Keys
        </h2>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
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
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                LINE Login Channel Secret ใหม่ (เว้นว่างถ้าไม่เปลี่ยน)
              </label>
              <input
                type="password"
                value={lineLoginChannelSecret}
                onChange={(e) => setLineLoginChannelSecret(e.target.value)}
                placeholder="เว้นว่างไว้หากใช้ค่าเดิม"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Super Admin LINE User ID
            </label>
            <input
              type="text"
              required
              value={superAdminLineUserId}
              onChange={(e) => setSuperAdminLineUserId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Google Gemini API Key ใหม่ (Paid Tier — เว้นว่างถ้าไม่เปลี่ยน)
            </label>
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder="เว้นว่างไว้หากใช้คีย์เดิม"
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
            disabled={saving}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่าระบบ"}
          </button>
        </form>
      </section>
    </div>
  );
}
