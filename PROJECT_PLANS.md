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
- [x] LINE Login v2.1 OAuth flow + signed `HttpOnly` cookie sessions + `SUPER_ADMIN` bootstrap
- [x] `PENDING` gate UI & user approval/scope management (`UserAgentScope`) with IDOR tests
- [x] AES-256-GCM encryption helper for `LineBot` secrets/tokens + Admin bot/group configuration UI
- [x] Multi-OA LINE Webhook endpoint with raw-body HMAC-SHA256 `X-Line-Signature` verification
- [x] Monthly Gemini budget tracker & Soft/Hard spend guard (`1,200` / `2,000` THB)
- [x] Two-tier bootstrap `.env` + one-time-token `/setup` web wizard (permanent `404` lock) + `/admin/settings` AES-256-GCM key rotation UI

### Sprint 2: `doc-worker` Extraction + PII Scrubber + Hybrid RAG with Citations
- [ ] `doc-worker` PDF, Word (`.docx`), and Excel (`.xlsx`) text/table extraction endpoints
- [ ] Local Regex PII Scrubber (Thai 13-digit National ID, phone numbers, HN patterns) for Lane A
- [ ] Local Thai OCR skeleton in `doc-worker` (preparing Lane B)
- [ ] Paid-tier Google Gen AI SDK embedding pipeline (`gemini-embedding-001` at `vector(768)`) + `pgvector` + full-text hybrid search
- [ ] RAG document versioning (`isActive = false` to exclude superseded Guidelines/MOUs while preserving audit history)
- [ ] Editable Gemini model ID strings across `AgentConfig` DB, Zod schemas, and Admin UI (removing hardcoded model enum limits)
- [ ] SSRF-hardened External Link & Google Drive downloader/exporter (public links + optional read-only Service Account, 20 MB cap, private/metadata IP blocking) archiving snapshots into `StoredFile` + `KnowledgeChunk` with `source_url` metadata
- [ ] Mandatory Zero-Hallucination Citation formatter (`file_name`, `page`, or `group_date`) + XML delimiter prompt wrapper

### Sprint 3: EMS Agent v1 (Auto-Triage, Q&A, Dashboard, Export, Audit, Master OA)
- [ ] EMS plugin module (`src/agents/ems/`) with 5-category background triage (`gemini-2.5-flash-lite`), Thai NIEMS levels (`แดง/เหลือง/เขียว/ขาว/ดำ`), 3 shifts (`เช้า 08:00-16:00`, `บ่าย 16:00-24:00`, `ดึก 00:00-08:00` midnight crossover), and Zero-Default Bias (`null` for missing timestamps)
- [ ] Active LINE group `@mention` Q&A open to all group members (not blocked by Web `PENDING` gate) via `mentionees` (`isSelf === true`), `quotedMessageId` context lookup, and strictly Reply API (`replyToken`) only
- [ ] Automatic detection and ingestion of Google Drive / external guideline URLs shared in active LINE group chats (flagging `ACCESS_DENIED` or failed links visibly in the Admin Review Queue)
- [ ] EMS Web Dashboard + scoped CSV download + Emergency PHI Purge tool (atomic disk + `RawMessage` + `KnowledgeChunk` deletion with `AuditLog`) + AI Extraction Review Queue
- [ ] Scoped DB edit UI with atomic immutable `AuditLog` writes
- [ ] Safe LINE Admin export via 15-minute One-Time `ExportToken` links (strictly restricted to `ACTIVE` `SUPER_ADMIN` or scoped `ADMIN_WHITELIST`)
- [ ] Master OA 1-on-1 `SUPER_ADMIN` control commands (+ Push API reserved strictly for `SUPER_ADMIN` budget/system alerts)
- [ ] Daily automated PostgreSQL backup script with 14–30 day retention rotation

### Sprint 4: ER Service Agent (Plugin #2)
- [ ] Isolated `src/agents/er/` plugin registration & domain tables/views
- [ ] ER triage/RAG prompts, LINE group onboarding, and scoped Dashboard views

### Sprint 5: Stats & Official Docs Agent (Plugin #3)
- [ ] Isolated `src/agents/stats-docs/` plugin accessible to all active group members and scoped dashboard users (not Super-Admin-only)
- [ ] Explicit `allowedSourceAgentIds` on `AgentConfig` enabling read-only cross-agent KPI aggregations without cross-agent DB edits + `gemini-2.5-pro` narrative drafting
- [ ] Official Thai `.docx` memo/report generator inside `doc-worker` (`ระเบียบงานสารบรรณ`: บันทึกข้อความ & หนังสือภายนอก, `TH Sarabun New` 16pt, official margins)

### Sprint 6: Refer Center Agent (Plugin #4 — Strict Lane B)
- [ ] Isolated `src/agents/refer/` plugin locked to `LANE_B_STRICT_PHI`
- [ ] Local Thai OCR + PHI redaction in `doc-worker` before any LLM processing (integrated with Admin AI Extraction Review Queue)
- [ ] Encrypted raw image/document storage with scheduled Auto-Purge job deleting expired Lane B PHI files (`expiresAt < now()`) from disk + audit verification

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

### ADR-006: Signed Cookie Sessions, Branded `SafeStoragePath` Isolation & Offline Mocked-Repository TDD
- **Decision:** Sign session cookies with HMAC-SHA256 (`SESSION_SECRET`) while always reloading live `User` role/status/scopes from PostgreSQL; confine local LINE media writes behind a branded `SafeStoragePath` type in `src/lib/storage/fs-sink.ts`; and structure Sprint 1 services around injectable repository interfaces (`ExportTokenRepository`, `AuthUserRepository`, `LineWebhookRepository`, `ApiUsageRepository`, `AdminServiceRepository`).
- **Why:** Re-querying PostgreSQL ensures revoked or suspended access takes effect immediately without waiting for cookie expiry; branded `SafeStoragePath` enforces path-traversal confinement statically and keeps `security/detect-non-literal-fs-filename` enabled across the entire codebase except the 12-line disk sink; and repository interfaces keep all RBAC/IDOR/Crypto/Webhook tests deterministic and 100% runnable offline without local Docker.

### ADR-007: LINE Quota Preservation, Group-vs-Web Permission Split & Embedding Standardization
- **Decision:** Separate active LINE group read-only `@mention` Q&A (open to all members of active groups via `replyToken` and `mentionees.isSelf`) from Web Dashboard `PENDING` gates and privileged LINE Admin commands; isolate cross-agent read-only aggregation behind `AgentConfig.allowedSourceAgentIds`; store Gemini model IDs as editable strings; and standardize embeddings on `gemini-embedding-001` (`outputDimensionality: 768`).
- **Why:** Prevents Web Dashboard onboarding gates from blocking frontline ER/EMS responders in active LINE groups while protecting admin mutations/exports, stays within LINE Thailand's free 25,000 replies/month quota, allows frictionless adoption of newer Gemini models, and guarantees consistent `vector(768)` similarity spaces unless intentionally re-indexed.

### ADR-008: Shared-VPS Container Isolation & SSRF-Hardened External Link Ingestion
- **Decision:** Isolate the Docker stack under project `name: er-line-ai`, bind Next.js strictly to `127.0.0.1:${APP_HOST_PORT:-3100}`, gate bundled Caddy behind the `standalone-caddy` profile and one-shot migrations behind a `tools` profile (`migrator` stage), and route all external Google Drive/guideline URL fetches through DNS-resolved IP filtering and snapshot archiving.
- **Why:** Allows safe co-location alongside existing VPS containers (`openclaw`, `webapp`) with zero port 80/443 or network/volume collisions, prevents SSRF attacks against internal hospital/VPS metadata endpoints when users share links in LINE groups, and preserves cited document snapshots locally even if external links later expire.

### ADR-009: Two-Tier Bootstrap Environment & One-Time Token Web Setup Wizard
- **Decision:** Separate `.env` into Tier-1 host bootstrap variables (`DATABASE_URL`, `APP_ENCRYPTION_KEY`, `SESSION_SECRET`, `APP_DOMAIN`, `APP_HOST_PORT`) and Tier-2 external secrets (`LINE_LOGIN_CHANNEL_ID`, `LINE_LOGIN_CHANNEL_SECRET`, `SUPER_ADMIN_LINE_USER_ID`, `GEMINI_API_KEY`) stored AES-256-GCM encrypted in `SystemConfig` via a single-use SHA-256-hashed setup token (`setup_token_hash`, 60-min TTL, rate-limited `/api/setup`, atomic conditional update, permanent `404` lock upon completion) plus `/admin/settings` for `SUPER_ADMIN` key rotation.
- **Why:** Lets VPS deployment automation stand up the Docker stack without the physician owner ever pasting Paid-Tier Gemini or LINE Login secrets into deployment chat logs, prevents first-run setup hijacking, and allows runtime key/budget rotation without container restarts.
