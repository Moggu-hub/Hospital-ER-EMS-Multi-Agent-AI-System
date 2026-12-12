# PROJECT_RULES.md — Hospital ER/EMS Multi-Agent AI System

## 1. Role & Communication Protocol (Non-IT Owner)
- The project owner is a physician (non-IT background) managing development via vibe-coding.
- NEVER assume the owner will manually audit raw code for bugs or security flaws.
- Before claiming ANY task or sprint is complete, you MUST execute all automated tests, linters, typechecks, and security verification scripts yourself, fix all failures, and present a concise **Verification Report in Thai** summarizing:
  1. What was built
  2. Automated test & security verification results (Pass/Fail counts)
  3. Any manual steps or `.env` keys required from the owner
- If a critical requirement is ambiguous, STOP and ask the owner in Thai before writing code. Never hallucinate APIs, schemas, or medical rules.

## 2. Architecture & Approved Tech Stack
- **Core App (Web + API + Webhook + AI Orchestrator):** Next.js (App Router, TypeScript strict mode) + Tailwind CSS + Prisma ORM.
- **Database:** PostgreSQL 16 + `pgvector` (Single DB for both SQL statistics and Vector RAG).
- **Document & OCR Sidecar:** Lightweight stateless Python FastAPI service (`doc-worker`) strictly for PDF/Word/Excel text extraction, Local Thai OCR + PHI Redaction (Lane B), and official Thai `.docx` generation. Do NOT connect `doc-worker` directly to PostgreSQL.
- **Reverse Proxy:** Caddy (automatic HTTPS for LINE Webhook and LINE Login).
- **Deployment:** Docker Compose (resource-efficient, targeting total RAM usage under 1.8 GB on VPS).
- **AI Provider:** Official Google Gen AI SDK (Paid Tier API Key ONLY). Never use unofficial OAuth wrappers or free-tier endpoints.
  - Default models (configurable dynamically from DB/Dashboard): `gemini-2.5-flash-lite` (background triage/extraction), `gemini-2.5-flash` (RAG Q&A/summaries), `gemini-2.5-pro` (official Thai docs & deep analysis).
- **Extensibility:** Use an **Agent Registry / Plugin Pattern**. Never hardcode agent logic solely for EMS. Adding ER, Stats/Docs, Refer, or Agent #5+ must require only registering a config + optional isolated domain module.

## 3. Mandatory TDD & Continuous Refactoring Workflow
Every feature and bug fix MUST strictly follow **Red -> Green -> Refactor**:
1. **RED:** Write failing unit and/or integration tests first (using Vitest for Next.js, Pytest for `doc-worker`). Confirm they fail for the expected reason.
2. **GREEN:** Write the minimal clean code required to make tests pass.
3. **REFACTOR:** Clean up the implementation while keeping all tests green:
   - Keep functions focused and modular (target under 40–50 lines per function; split complex logic into pure helper functions).
   - Separate routes/controllers, business services, DB repositories, and AI prompt templates cleanly.
   - Eliminate dead code, unused imports, duplicated logic (DRY), and `any` types.
   - Re-run the full verification suite after refactoring.

## 4. Security & PDPA Standards (Non-Negotiable)
Comply with **OWASP Web Top 10**, **OWASP Top 10 for LLM Applications**, **OWASP ASVS Level 2**, and **Thailand PDPA Section 26 (Sensitive Health Data)**:

### 4.1 Authentication & RBAC (Zero-Trust)
- Authenticate Web Dashboard users via **LINE Login**, linking `line_user_id` across LINE chat and Web.
- **Pending Gate:** Newly logged-in users MUST default to status `PENDING` with zero data access until approved by `SUPER_ADMIN`.
- **Roles & Scopes:**
  - `SUPER_ADMIN`: Full access to all agents, system settings, model switching, user approval, audit logs, 1-on-1 Master OA commands, and DB export. Bootstrapped via `SUPER_ADMIN_LINE_USER_ID` env var.
  - `ADMIN_WHITELIST` (scoped per Agent/Group): LINE `@mention` Q&A + LINE export command (scoped); Web Dashboard view, CSV download, and DB edit ONLY within assigned scopes.
  - `USER` (scoped per Agent/Group): LINE `@mention` Q&A (read-only, scoped); Web Dashboard view and CSV download ONLY within assigned scopes.
- **IDOR Prevention:** Every API route and server action MUST verify authentication AND check `user_agent_scopes` server-side. Never trust client-supplied `role`, `userId`, or `agentId`.
- **Mandatory Audit Trail:** Every DB edit by `ADMIN_WHITELIST` or `SUPER_ADMIN` MUST atomically write an immutable record to `audit_logs` (`actor_id`, `table_name`, `record_id`, `action`, `diff_before_after_json`, `timestamp`).
- **Safe LINE Export:** Never dump raw database files directly into a LINE group chat. Generate a **One-Time Download Link (expires in 15 minutes)** strictly bound to the requesting Admin's `line_user_id` session.

### 4.2 Cryptography, Webhooks & Secrets
- Verify `X-Line-Signature` (HMAC-SHA256 using raw request body and timing-safe comparison) on EVERY LINE Webhook request. Reject invalid signatures with `401`.
- Encrypt all LINE `channel_secret` and `channel_access_token` values at rest in PostgreSQL using **AES-256-GCM** with `APP_ENCRYPTION_KEY` from environment variables.
- Store sessions in signed, `HttpOnly`, `Secure`, `SameSite=Lax` cookies.
- Never commit `.env` files, real API keys, or patient data into Git.

### 4.3 Dual-Lane PDPA & LLM Guardrails
- **Lane A (Standard Groups):** Run local Regex PII Scrubber (Thai 13-digit National ID, phone numbers, HN patterns) before sending chat text to Gemini API.
- **Lane B (Strict PHI Groups — e.g., Refer):** NEVER send raw images or unredacted text to any external Cloud API. Process locally via `doc-worker` OCR + PHI redaction first; encrypt raw files at rest with auto-purge TTL.
- **LLM Security:**
  - Separate system instructions from untrusted LINE chat content using strict XML delimiters.
  - AI SQL tools MUST run read-only queries strictly filtered by the active `agent_id` / `group_id` scope (no `INSERT/UPDATE/DELETE/DROP`).
  - Zero-Hallucination Citation Rule: Every RAG answer MUST cite its verified source (`file_name`, `page`, or `group_date`). If no supporting record exists, reply honestly that the information is not in the database.
- **Budget Guardrail:** Log all Gemini token usage in `api_usage_logs` (estimated THB). Enforce Soft Alert (1,200 THB/month) and Hard Limit (2,000 THB/month) to halt non-critical background ingestion if exceeded.

## 5. Continuous Verification Gate (`npm run verify`)
Before completing any task, ALL of the following MUST pass with zero errors:
1. `npm run typecheck` (TypeScript strict check)
2. `npm run lint` (ESLint including security rules, no ignored security warnings)
3. `npm run test` (All TDD unit, integration, RBAC IDOR, and security tests)
4. `npm audit --audit-level=high` (Zero high/critical vulnerabilities in production deps)
5. Secret scan check (ensure no hardcoded keys/tokens exist in tracked files)

## 6. Documentation & Commenting Discipline
- **In-Code Comments (STRICT):**
  - Write **short 1–2 line comments ONLY at critical decision points** explaining **WHY** (e.g., PDPA legal boundary, LINE content expiry workaround, RBAC security invariant, non-obvious medical KPI calculation).
  - **FORBIDDEN:** Do NOT write comments explaining standard syntax (e.g., `// Map items to array`, `// Return response`), do NOT write redundant property comments, and do NOT write verbose multi-line JSDoc blocks.
- **Living Project Docs:**
  - Keep `PROJECT_PLANS.md` updated with completed tasks and Architecture Decision Records (ADRs) whenever a structural choice is made.
  - Keep `HANDOVER_MANUAL.md` updated with setup, backup/restore, and troubleshooting instructions so another engineer or AI can take over seamlessly.
