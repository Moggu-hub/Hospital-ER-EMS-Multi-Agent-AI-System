// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

"use client";

import { useState } from "react";
import { GEMINI_ALLOWED_MODELS } from "@/lib/ai/pricing";

export interface AgentRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  systemPrompt: string;
  defaultModel: string;
  isActive: boolean;
  isMaster: boolean;
}

export interface BotRow {
  id: string;
  botSlug: string;
  name: string;
  channelId: string;
  maskedChannelSecret: string;
  maskedAccessToken: string;
  agentId: string;
  isMasterBot: boolean;
  isActive: boolean;
}

export interface GroupRow {
  id: string;
  lineGroupId: string;
  groupName: string;
  lineBotId: string;
  agentId: string;
  pdpaLane: "LANE_A_STANDARD" | "LANE_B_STRICT_PHI";
  isActive: boolean;
}

export function AgentsManager({
  initialAgents,
  initialBots,
  initialGroups,
}: {
  initialAgents: AgentRow[];
  initialBots: BotRow[];
  initialGroups: GroupRow[];
}) {
  const [agents, setAgents] = useState<AgentRow[]>(initialAgents);
  const [bots, setBots] = useState<BotRow[]>(initialBots);
  const [groups, setGroups] = useState<GroupRow[]>(initialGroups);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [newSlug, setNewSlug] = useState("");
  const [newAgentName, setNewAgentName] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [newModel, setNewModel] = useState<string>("gemini-2.5-flash");

  const [botSlug, setBotSlug] = useState("");
  const [botName, setBotName] = useState("");
  const [channelId, setChannelId] = useState("");
  const [channelSecret, setChannelSecret] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [botAgentId, setBotAgentId] = useState(initialAgents[0]?.id ?? "");

  async function createAgent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    const response = await fetch("/api/admin/agents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: newSlug,
        name: newAgentName,
        systemPrompt: newPrompt,
        defaultModel: newModel,
      }),
    });
    const payload = (await response.json()) as { agent?: AgentRow; error?: string };
    if (!response.ok || !payload.agent) {
      setFeedback(payload.error ?? "สร้าง Agent ไม่สำเร็จ");
      return;
    }
    const created = payload.agent;
    setAgents((prev) => [...prev, created]);
    setNewSlug("");
    setNewAgentName("");
    setNewPrompt("");
    setFeedback(`เพิ่ม Agent "${created.name}" และบันทึก Audit Log แล้ว`);
  }

  async function saveAgent(agent: AgentRow) {
    setFeedback(null);
    const response = await fetch(`/api/admin/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: agent.name,
        systemPrompt: agent.systemPrompt,
        defaultModel: agent.defaultModel,
        isActive: agent.isActive,
      }),
    });
    const payload = (await response.json()) as { agent?: AgentRow; error?: string };
    if (!response.ok || !payload.agent) {
      setFeedback(payload.error ?? "บันทึก Agent ไม่สำเร็จ");
      return;
    }
    const updated = payload.agent;
    setAgents((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setFeedback(`อัปเดต ${updated.name} (${updated.defaultModel}) แล้ว`);
  }

  async function createBot(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    const response = await fetch("/api/admin/bots", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        botSlug,
        name: botName,
        channelId,
        channelSecret,
        accessToken,
        agentId: botAgentId,
      }),
    });
    const payload = (await response.json()) as { bot?: BotRow; error?: string };
    if (!response.ok || !payload.bot) {
      setFeedback(payload.error ?? "เพิ่ม LINE OA Bot ไม่สำเร็จ");
      return;
    }
    const createdBot = payload.bot;
    setBots((prev) => [...prev, createdBot]);
    setBotSlug("");
    setBotName("");
    setChannelId("");
    setChannelSecret("");
    setAccessToken("");
    setFeedback(`เข้ารหัสและบันทึก LINE Bot "${createdBot.botSlug}" แล้ว`);
  }

  async function saveGroup(group: GroupRow) {
    setFeedback(null);
    const response = await fetch(`/api/admin/groups/${group.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        groupName: group.groupName,
        agentId: group.agentId,
        pdpaLane: group.pdpaLane,
        isActive: group.isActive,
      }),
    });
    const payload = (await response.json()) as { group?: GroupRow; error?: string };
    if (!response.ok || !payload.group) {
      setFeedback(payload.error ?? "อัปเดตกลุ่ม LINE ไม่สำเร็จ");
      return;
    }
    const updated = payload.group;
    setGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    setFeedback(`อัปเดตกลุ่ม "${updated.groupName}" (${updated.pdpaLane}) แล้ว`);
  }

  return (
    <div className="space-y-8">
      {feedback ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      ) : null}

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          1. Logical Sub-Agents & โมเดล Gemini
        </h2>
        <div className="space-y-4">
          {agents.map((agent) => (
            <div
              key={agent.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-semibold text-emerald-700">
                    /{agent.slug}
                  </span>
                  <h3 className="font-bold text-slate-900">{agent.name}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={agent.defaultModel}
                    onChange={(e) =>
                      setAgents((prev) =>
                        prev.map((a) =>
                          a.id === agent.id
                            ? { ...a, defaultModel: e.target.value }
                            : a,
                        ),
                      )
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {GEMINI_ALLOWED_MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={agent.isActive}
                      onChange={(e) =>
                        setAgents((prev) =>
                          prev.map((a) =>
                            a.id === agent.id
                              ? { ...a, isActive: e.target.checked }
                              : a,
                          ),
                        )
                      }
                    />
                    <span>เปิดใช้งาน</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => saveAgent(agent)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    บันทึก Agent
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                value={agent.systemPrompt}
                onChange={(e) =>
                  setAgents((prev) =>
                    prev.map((a) =>
                      a.id === agent.id
                        ? { ...a, systemPrompt: e.target.value }
                        : a,
                    ),
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs"
              />
            </div>
          ))}
        </div>

        <form onSubmit={createAgent} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <input
            type="text"
            required
            placeholder="slug (เช่น er, refer)"
            value={newSlug}
            onChange={(e) => setNewSlug(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="ชื่อ Agent (เช่น ER Service Agent)"
            value={newAgentName}
            onChange={(e) => setNewAgentName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {GEMINI_ALLOWED_MODELS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <textarea
            required
            rows={2}
            placeholder="System Prompt (อย่างน้อย 10 ตัวอักษร)"
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <button
            type="submit"
            className="w-fit rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            + ลงทะเบียน Agent ใหม่
          </button>
        </form>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          2. LINE Official Accounts (เข้ารหัส AES-256-GCM)
        </h2>
        <div className="space-y-2 text-sm">
          {bots.map((bot) => (
            <div
              key={bot.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {bot.name} (<span className="font-mono">{bot.botSlug}</span>)
                </p>
                <p className="font-mono text-xs text-slate-600">
                  Webhook: /api/webhooks/line/{bot.botSlug} | Secret:{" "}
                  {bot.maskedChannelSecret} | Token: {bot.maskedAccessToken}
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                {bot.isActive ? "Active" : "Disabled"}
              </span>
            </div>
          ))}
        </div>

        <form onSubmit={createBot} className="grid gap-3 border-t pt-4 sm:grid-cols-2">
          <input
            type="text"
            required
            placeholder="botSlug (เช่น ems-oa)"
            value={botSlug}
            onChange={(e) => setBotSlug(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="ชื่อ LINE OA"
            value={botName}
            onChange={(e) => setBotName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Channel ID"
            value={channelId}
            onChange={(e) => setChannelId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={botAgentId}
            onChange={(e) => setBotAgentId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                ผูกกับ Agent: {a.name}
              </option>
            ))}
          </select>
          <input
            type="password"
            required
            placeholder="Channel Secret (เข้ารหัสก่อนบันทึก)"
            value={channelSecret}
            onChange={(e) => setChannelSecret(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            placeholder="Channel Access Token (เข้ารหัสก่อนบันทึก)"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-fit rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            + เพิ่ม LINE OA Bot
          </button>
        </form>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          3. กลุ่ม LINE ที่ตรวจพบ & นโยบาย PDPA Lane A/B
        </h2>
        {groups.length === 0 ? (
          <p className="text-sm text-slate-500">
            ยังไม่มีกลุ่ม LINE เข้ามาในระบบ (เมื่อเชิญบอทเข้ากลุ่ม กลุ่มจะขึ้นที่นี่ในสถานะปิดใช้งานอัตโนมัติ)
          </p>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => (
              <div
                key={group.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
              >
                <div className="space-y-1">
                  <input
                    type="text"
                    value={group.groupName}
                    onChange={(e) =>
                      setGroups((prev) =>
                        prev.map((g) =>
                          g.id === group.id
                            ? { ...g, groupName: e.target.value }
                            : g,
                        ),
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold"
                  />
                  <p className="font-mono text-xs text-slate-500">
                    {group.lineGroupId}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={group.agentId}
                    onChange={(e) =>
                      setGroups((prev) =>
                        prev.map((g) =>
                          g.id === group.id
                            ? { ...g, agentId: e.target.value }
                            : g,
                        ),
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.slug}
                      </option>
                    ))}
                  </select>
                  <select
                    value={group.pdpaLane}
                    onChange={(e) =>
                      setGroups((prev) =>
                        prev.map((g) =>
                          g.id === group.id
                            ? {
                                ...g,
                                pdpaLane: e.target.value as GroupRow["pdpaLane"],
                              }
                            : g,
                        ),
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="LANE_A_STANDARD">LANE_A_STANDARD</option>
                    <option value="LANE_B_STRICT_PHI">LANE_B_STRICT_PHI</option>
                  </select>
                  <label className="inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={group.isActive}
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((g) =>
                            g.id === group.id
                              ? { ...g, isActive: e.target.checked }
                              : g,
                          ),
                        )
                      }
                    />
                    <span>เปิดรับข้อมูล</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => saveGroup(group)}
                    className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
                  >
                    บันทึก
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
