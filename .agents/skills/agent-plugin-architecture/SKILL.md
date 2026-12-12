---
name: agent-plugin-architecture
description: >-
  Use when creating or extending Logical Sub-Agents (EMS, ER, Stats/Docs, Refer,
  or Agent #5+) so every agent registers cleanly through the Agent Registry
  without hardcoding domain logic into shared core routes.
---

# Agent Registry & Plugin Pattern

## Design Invariant
Core webhook routing, LINE Login RBAC, RAG search, budget accounting, and audit logging belong in `src/lib/` and MUST stay agent-agnostic. Domain behavior for EMS, ER, Stats/Docs, or Refer lives in isolated modules under `src/agents/<slug>/` registered in `src/agents/registry.ts`.

## Steps to Add a New Sub-Agent
1. Create an isolated module folder `src/agents/<slug>/` (e.g. `src/agents/er/`) exporting an `AgentPlugin` definition matching `src/agents/types.ts`.
2. Define its `slug`, display name, default `PdpaLane`, default Gemini model tier, triage categories, and optional domain handler hooks.
3. Register the plugin via `registerAgent()` (or through a dedicated bootstrap module) and ensure a matching `AgentConfig` row exists in PostgreSQL.
4. Keep SQL tools and RAG queries strictly parameterized by `agentId` so cross-agent data leakage is impossible.
5. Add unit tests in `tests/` verifying registration, duplicate-slug rejection, PDPA lane enforcement, and RBAC scope isolation for the new `slug`.
