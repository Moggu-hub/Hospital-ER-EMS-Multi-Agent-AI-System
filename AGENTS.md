# AGENTS.md — AI Coding Agent Entry Point

## Mission
Hospital ER/EMS Multi-Agent AI System integrating LINE Official Accounts (Multi-OA), PostgreSQL 16 + `pgvector` (SQL KPIs + Vector RAG), a stateless Python `doc-worker` (document extraction, local Thai OCR/PHI redaction, official Thai `.docx` export), and a Next.js RBAC Web Dashboard.

The project owner is a physician (non-IT background). Every completed task MUST end with all automated verification checks passing and a concise **Verification Report in Thai**.

## Mandatory Governance Documents
Read these before modifying code:
1. [PROJECT_RULES.md](./PROJECT_RULES.md) — Binding architecture, strict TDD, OWASP/PDPA Section 26 security invariants, commenting discipline, and Thai reporting rules.
2. [REQUIREMENTS_SPEC.md](./REQUIREMENTS_SPEC.md) — Binding business, clinical, LINE Messaging API, model/embedding, Google Drive link, and operational specifications across Sprint 2–6.
3. [PROJECT_PLANS.md](./PROJECT_PLANS.md) — Sprint 0–6 roadmap, completed checkboxes, and Architecture Decision Records (ADRs).
4. [HANDOVER_MANUAL.md](./HANDOVER_MANUAL.md) — Setup, environment variables, Docker/Caddy startup, PostgreSQL backup/restore, and troubleshooting.
5. [DEPLOY_VPS.md](./DEPLOY_VPS.md) — Shared-VPS container isolation, reverse-proxy setup, and 4-point Live Smoke Test checklist.
6. [DISCLAIMER.md](./DISCLAIMER.md) & [SECURITY.md](./SECURITY.md) — Medical non-SaMD legal disclaimer, Apache-2.0 licensing (`LICENSE` / `NOTICE`), and vulnerability reporting policy.

> **Licensing Invariant:** Source files under `src/` (excluding `src/generated/`), `scripts/`, `prisma/seed.ts`, and `doc-worker/app/` carry the Apache-2.0 SPDX license header (`Copyright 2026 Pittayut Jansutjawan`). Preserve this header when creating new source files.

## Project Skills (`.agents/skills/`)
- [tdd-workflow](./.agents/skills/tdd-workflow/SKILL.md) — Red-Green-Refactor loop, Vitest/Pytest commands, modularity & WHY-only comments.
- [security-gate](./.agents/skills/security-gate/SKILL.md) — OWASP Web/LLM/ASVS L2 & Thailand PDPA Section 26 checklist.
- [agent-plugin-architecture](./.agents/skills/agent-plugin-architecture/SKILL.md) — Adding new Logical Sub-Agents without modifying existing agents.

## Tech Stack & Key Directories
- `src/app/` — Next.js App Router pages, LINE Login auth routes, webhook & dashboard API endpoints.
- `src/lib/` — Shared core utilities (`env.ts`, `db.ts`, cryptography, security helpers, LLM/RAG core).
- `src/agents/` — Agent Registry (`types.ts`, `registry.ts`) and isolated Logical Sub-Agent plugins (EMS, ER, Stats/Docs, Refer).
- `prisma/` — `schema.prisma` (`pgvector` enabled) and migrations; configuration in `prisma.config.ts`.
- `scripts/` — Verification and security scripts (`secret-scan.ts`).
- `tests/` — Vitest unit, integration, RBAC/IDOR, and security tests.
- `doc-worker/` — Stateless Python FastAPI sidecar (`app/main.py`, `tests/`). NEVER connect `doc-worker` to PostgreSQL.
- `docker-compose.yml` & `Caddyfile.example` — Production stack (< 1.8 GB total RAM).

## Verification Commands
Run before reporting ANY task complete (zero errors, zero security warnings):
- **Linux / macOS:** `npm run verify`
- **Windows PowerShell (if `npm.ps1` policy blocks `npm`):** `npm.cmd run verify`
- **Prisma check:** `npm run db:validate` (or `npm.cmd run db:validate`)
- **Python `doc-worker` tests:** `doc-worker/.venv/Scripts/python.exe -m pytest doc-worker/tests -v` (or `.venv/bin/pytest` on Linux)

`npm run verify` executes: `typecheck` -> `lint` (`--max-warnings=0`) -> `test` -> `security:secrets` -> `audit` (`--audit-level=high`).
