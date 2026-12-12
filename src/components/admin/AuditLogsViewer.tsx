// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

"use client";

import { useState } from "react";

export interface AuditLogRow {
  id: string;
  actorName: string;
  actorLineUserId: string;
  tableName: string;
  recordId: string;
  action: string;
  beforeJson: unknown;
  afterJson: unknown;
  ipAddress: string | null;
  createdAt: string;
}

export function AuditLogsViewer({
  initialLogs,
}: {
  initialLogs: AuditLogRow[];
}) {
  const [logs, setLogs] = useState<AuditLogRow[]>(initialLogs);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await fetch(
        `/api/admin/audit-logs?q=${encodeURIComponent(query)}`,
      );
      if (response.ok) {
        const data = (await response.json()) as { logs?: AuditLogRow[] };
        setLogs(data.logs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ค้นหาชื่อผู้แก้ไข, ชื่อตาราง, หรือ record ID..."
          className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "กำลังค้นหา..." : "ค้นหา"}
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">เวลา</th>
              <th className="px-4 py-3">ผู้ดำเนินการ</th>
              <th className="px-4 py-3">การกระทำ</th>
              <th className="px-4 py-3">ตาราง / Record</th>
              <th className="px-4 py-3">Diff (Before → After)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  ไม่พบบันทึก Audit Log
                </td>
              </tr>
            ) : (
              logs.map((entry) => (
                <tr key={entry.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {new Date(entry.createdAt).toLocaleString("th-TH")}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{entry.actorName}</p>
                    <p className="font-mono text-slate-500">{entry.ipAddress ?? "-"}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">
                    {entry.action}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700">
                    {entry.tableName} / {entry.recordId}
                  </td>
                  <td className="max-w-md px-4 py-3">
                    <pre className="overflow-x-auto rounded bg-slate-50 p-2 text-[11px] text-slate-700">
                      {JSON.stringify(
                        { before: entry.beforeJson, after: entry.afterJson },
                        null,
                        2,
                      )}
                    </pre>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
