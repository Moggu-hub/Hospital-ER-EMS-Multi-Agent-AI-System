// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

"use client";

import { useState } from "react";

export interface UserRow {
  id: string;
  lineUserId: string;
  displayName: string;
  role: "SUPER_ADMIN" | "ADMIN_WHITELIST" | "USER";
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  scopes: Array<{ agentId: string; canEditDb: boolean; canExportDb: boolean }>;
  createdAt: string;
}

export interface AgentOption {
  id: string;
  slug: string;
  name: string;
}

export function UsersManager({
  initialUsers,
  agents,
}: {
  initialUsers: UserRow[];
  agents: AgentOption[];
}) {
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function updateLocalUser(userId: string, updater: (u: UserRow) => UserRow) {
    setUsers((prev) => prev.map((u) => (u.id === userId ? updater(u) : u)));
  }

  function toggleScope(userId: string, agentId: string) {
    updateLocalUser(userId, (user) => {
      const exists = user.scopes.some((s) => s.agentId === agentId);
      const nextScopes = exists
        ? user.scopes.filter((s) => s.agentId !== agentId)
        : [
            ...user.scopes,
            {
              agentId,
              canEditDb: user.role === "ADMIN_WHITELIST",
              canExportDb: user.role === "ADMIN_WHITELIST",
            },
          ];
      return { ...user, scopes: nextScopes };
    });
  }

  async function saveUser(user: UserRow) {
    setSavingId(user.id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          role: user.role,
          status: user.status,
          scopes: user.scopes,
        }),
      });
      const payload = (await response.json()) as {
        user?: UserRow;
        error?: string;
      };
      if (!response.ok || !payload.user) {
        setFeedback(payload.error ?? "บันทึกข้อมูลผู้ใช้ไม่สำเร็จ");
        return;
      }
      const savedUser = payload.user;
      updateLocalUser(user.id, (prev) => ({ ...prev, ...savedUser }));
      setFeedback(`บันทึกสิทธิ์ของ ${user.displayName} และลง Audit Log แล้ว`);
    } catch {
      setFeedback("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">ผู้ใช้งาน</th>
              <th className="px-4 py-3">สถานะ</th>
              <th className="px-4 py-3">บทบาท</th>
              <th className="px-4 py-3">ขอบเขต Agent</th>
              <th className="px-4 py-3 text-right">การจัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((user) => (
              <tr key={user.id} className="align-top">
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{user.displayName}</p>
                  <p className="font-mono text-xs text-slate-500">{user.lineUserId}</p>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={user.status}
                    onChange={(e) =>
                      updateLocalUser(user.id, (u) => ({
                        ...u,
                        status: e.target.value as UserRow["status"],
                      }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="PENDING">PENDING (รออนุมัติ)</option>
                    <option value="ACTIVE">ACTIVE (ใช้งานได้)</option>
                    <option value="SUSPENDED">SUSPENDED (ระงับ)</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={user.role}
                    onChange={(e) =>
                      updateLocalUser(user.id, (u) => ({
                        ...u,
                        role: e.target.value as UserRow["role"],
                      }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="USER">USER (อ่าน/ดาวน์โหลดตามสิทธิ์)</option>
                    <option value="ADMIN_WHITELIST">ADMIN_WHITELIST</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    {agents.map((agent) => {
                      const assigned = user.scopes.some(
                        (s) => s.agentId === agent.id,
                      );
                      return (
                        <label
                          key={agent.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={assigned}
                            onChange={() => toggleScope(user.id, agent.id)}
                          />
                          <span>{agent.slug}</span>
                        </label>
                      );
                    })}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    disabled={savingId === user.id}
                    onClick={() => saveUser(user)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {savingId === user.id ? "กำลังบันทึก..." : "บันทึก"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
