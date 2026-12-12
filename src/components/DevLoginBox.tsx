// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DevLoginBox() {
  const router = useRouter();
  const [lineUserId, setLineUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/dev-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lineUserId,
          displayName: displayName || undefined,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        user?: { status: string; role: string };
      };
      if (!response.ok) {
        setError(payload.error ?? "เข้าสู่ระบบทดสอบไม่สำเร็จ");
        return;
      }
      if (payload.user?.status !== "ACTIVE") {
        router.push("/pending");
      } else if (payload.user.role === "SUPER_ADMIN") {
        router.push("/admin/users");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
        Development Mode Only
      </p>
      <p className="mt-1 text-xs text-amber-700">
        สำหรับทดสอบในเครื่องพัฒนา (ปิดอัตโนมัติใน Production)
      </p>
      <div className="mt-3 space-y-2">
        <input
          type="text"
          required
          placeholder="LINE User ID (เช่น U123456...)"
          value={lineUserId}
          onChange={(e) => setLineUserId(e.target.value)}
          className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="ชื่อที่แสดง (ไม่บังคับ)"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
        />
      </div>
      {error ? <p className="mt-2 text-xs text-rose-600">{error}</p> : null}
      <button
        type="submit"
        disabled={submitting}
        className="mt-3 w-full rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-50"
      >
        {submitting ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบจำลอง (DEV)"}
      </button>
    </form>
  );
}
