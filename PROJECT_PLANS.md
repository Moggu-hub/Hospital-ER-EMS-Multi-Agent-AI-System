# PROJECT_PLANS.md — Roadmap & Architecture Decisions

## Project Roadmap (Sprint 0 – Sprint 6)

### Sprint 0: Foundation, Scaffolding, Docker, Schema & Verify Harness
- [x] Governance & AI-agnostic docs (`AGENTS.md`, `PROJECT_RULES.md`, `PROJECT_PLANS.md`, `HANDOVER_MANUAL.md`, 3 `.agents/skills/`)
- [x] Next.js (App Router, TypeScript strict, Tailwind CSS) root initialization
- [x] Stateless Python FastAPI `doc-worker` skeleton (`/health`) + Pytest
- [x] Docker Compose (`db` pgvector:pg16, `app`, internal `doc-worker`, `caddy`) + `Caddyfile.example` + `.env.example` + strict `.gitignore`
- [x] Prisma schema (`pgvector` + Core Auth/RBAC, Multi-OA/PDPA, RAG, EMS Phase 1, Audit/Export/Budget models)
- [x] TDD verification harness (`npm run verify`: typecheck, ESLint security rules, Vitest, secret-scanner, npm audit)

### Sprint 1: Auth, RBAC, Multi-OA Webhook, Admin Settings & Budget Guard
- [ ] LINE Login v2.1 OAuth flow + signed `HttpOnly` cookie sessions + `SUPER_ADMIN` bootstrap
- [ ] `PENDING` gate UI & user approval/scope management (`UserAgentScope`) with IDOR tests
- [ ] AES-256-GCM encryption helper for `LineBot` secrets/tokens + Admin bot/group configuration UI
- [ ] Multi-OA LINE Webhook endpoint with raw-body HMAC-SHA256 `X-Line-Signature` verification
- [ ] Monthly Gemini budget tracker & Soft/Hard spend guard (`1,200` / `2,000` THB)

### Sprint 2: `doc-worker` Extraction + PII Scrubber + Hybrid RAG with Citations
- [ ] `doc-worker` PDF, Word (`.docx`), and Excel (`.xlsx`) text/table extraction endpoints
- [ ] Local Regex PII Scrubber (Thai 13-digit National ID, phone numbers, HN patterns) for Lane A
- [ ] Local Thai OCR skeleton in `doc-worker` (preparing Lane B)
- [ ] Paid-tier Google Gen AI SDK embedding pipeline + `pgvector` + full-text hybrid search
- [ ] Mandatory Zero-Hallucination Citation formatter (`file_name`, `page`, or `group_date`) + XML delimiter prompt wrapper

### Sprint 3: EMS Agent v1 (Auto-Triage, Q&A, Dashboard, Export, Audit, Master OA)
- [ ] EMS plugin module (`src/agents/ems/`) with 5-category background triage (`gemini-2.5-flash-lite`)
- [ ] `@mention` Q&A in LINE groups (hybrid RAG + read-only scoped SQL tool)
- [ ] EMS Web Dashboard + scoped CSV download
- [ ] Scoped DB edit UI with atomic immutable `AuditLog` writes
- [ ] Safe LINE Admin export via 15-minute One-Time `ExportToken` links
- [ ] Master OA 1-on-1 `SUPER_ADMIN` control commands

### Sprint 4: ER Service Agent (Plugin #2)
- [ ] Isolated `src/agents/er/` plugin registration & domain tables/views
- [ ] ER triage/RAG prompts, LINE group onboarding, and scoped Dashboard views

### Sprint 5: Stats & Official Docs Agent (Plugin #3)
- [ ] Isolated `src/agents/stats-docs/` plugin accessible to all group members within scope
- [ ] Read-only cross-period KPI queries + `gemini-2.5-pro` narrative drafting
- [ ] Official Thai `.docx` memo/report generator inside `doc-worker`

### Sprint 6: Refer Center Agent (Plugin #4 — Strict Lane B)
- [ ] Isolated `src/agents/refer/` plugin locked to `LANE_B_STRICT_PHI`
- [ ] Local Thai OCR + PHI redaction in `doc-worker` before any LLM processing
- [ ] Encrypted raw image/document storage with automated TTL purge job & audit verification

---

## Architecture Decision Records (ADRs)

### ADR-001: Single PostgreSQL 16 + `pgvector` Database
- **Decision:** Store relational records, audit logs, usage logs, and 768-dimension vector embeddings in one PostgreSQL 16 instance (`pgvector/pgvector:pg16`).
- **Why:** Reduces VPS memory overhead (< 1.8 GB total RAM target) and enables transactional scope filtering + hybrid SQL/RAG queries without syncing an external vector database.

### ADR-002: Stateless Python `doc-worker` Sidecar (No Direct DB Access)
- **Decision:** Isolate PDF/Word/Excel parsing, Thai `.docx` rendering, and Lane B local Thai OCR + PHI redaction in an internal FastAPI container that never connects to PostgreSQL or exposes public ports.
- **Why:** Enforces a strict PDPA Section 26 security boundary and avoids bloating the Next.js container with native document/OCR binaries.

### ADR-003: Agent Registry / Plugin Pattern
- **Decision:** Model each hospital workflow (`ems`, `er`, `stats-docs`, `refer`) as a registered plugin paired with `AgentConfig` rows in PostgreSQL rather than branching on hardcoded EMS conditions.
- **Why:** Prevents regressions when adding Agents #2–#5+ and ensures RBAC scopes and SQL/RAG filters apply uniformly per `agentId`.

### ADR-004: Zero-Trust RBAC, Pending Gate & Encrypted Multi-OA Credentials
- **Decision:** Default every LINE Login user to `PENDING`, enforce server-side `UserAgentScope` checks on all APIs, encrypt LINE bot secrets with AES-256-GCM, and issue 15-minute one-time tokens instead of sending raw exports into LINE groups.
- **Why:** Prevents IDOR/horizontal privilege escalation and satisfies OWASP ASVS Level 2 and Thailand PDPA Section 26 health data protections.

### ADR-005: Prisma 7 Driver Adapter (`@prisma/adapter-pg`) + Standalone Next.js Build
- **Decision:** Use Prisma 7 with `prisma.config.ts`, generated client in `src/generated/prisma`, `@prisma/adapter-pg`, Next.js `output: "standalone"`, and an npm `overrides` pin (`"effect": "3.22.6"`) for `@prisma/config`.
- **Why:** Aligns with Prisma 7's explicit Postgres pool architecture, minimizes Docker image size and runtime RAM on the hospital VPS, and mitigates high-severity advisory `GHSA-7589-6fvf-x4pw` (`effect <= 3.22.0`) inside `prisma`'s `@prisma/config` dependency so `npm audit --audit-level=high` passes with zero vulnerabilities.
