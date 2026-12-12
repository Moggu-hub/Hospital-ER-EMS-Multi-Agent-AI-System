# REQUIREMENTS_SPEC.md — Binding Business, Clinical, Security & Operational Specifications

This document captures permanent requirements governing Sprint 2 through Sprint 6. Read alongside [PROJECT_RULES.md](./PROJECT_RULES.md) and [PROJECT_PLANS.md](./PROJECT_PLANS.md) before designing or implementing any feature.

---

## 1. LINE Group vs. Web Dashboard Permission Split *(Sprint 3+)*
- **Active LINE Group Read-Only Q&A:** Inside any active LINE group (`LineGroup.isActive === true`), ANY member in that group MAY `@mention` the bot for Read-only Q&A scoped strictly to that group's assigned Agent immediately. Group Q&A MUST NOT be blocked by the Web Dashboard `PENDING` gate or require prior LINE Login.
- **Privileged LINE Commands:** Any privileged LINE command (such as requesting a DB export via a 15-minute One-Time Download Link) MUST strictly verify that the sender's `lineUserId` belongs to an `ACTIVE` `SUPER_ADMIN` or a scoped `ACTIVE` `ADMIN_WHITELIST` user for that Agent.
- **Master OA 1-on-1 Control:** 1-on-1 chat with the Master OA is restricted strictly to `SUPER_ADMIN`, granting full cross-agent read/query/export/status control.

## 2. Cross-Agent Read Scope (`Stats & Official Docs Agent`) *(Sprint 5)*
- **Open Group & Scoped User Access:** `Stats & Official Docs` is NOT `SUPER_ADMIN`-only; all members in its active LINE group and scoped Web Dashboard users (`USER` / `ADMIN_WHITELIST`) may query it within scope.
- **Explicit Source Agent Allowlist:** Add an explicit `allowedSourceAgentIds` configuration on `AgentConfig` so `stats-docs` can execute Read-only SQL/KPI aggregations across multiple permitted source agents (e.g., `ems` + `er` + `refer`) without weakening IDOR isolation or permitting cross-agent DB edits (`EDIT_DB` remains strictly confined to an Admin's direct scope).

## 3. LINE Messaging API Cost & Behavior Rules *(Sprint 3+)*
- **Reply API Only for Groups:** Strictly use LINE **Reply API (`replyToken`)** for ALL group responses to remain within LINE Thailand's free 25,000 replies/month quota. NEVER use Push API for group replies; reserve Push API solely for `SUPER_ADMIN` 1-on-1 budget or system alerts.
- **Reliable Mention Detection:** Detect bot `@mention` invocations via `event.message.mention.mentionees` where `isSelf === true`, never brittle display-name substring matching.
- **Reply-Context Lookup:** When a user replies to an earlier chat message or uploaded file and `@mentions` the bot, resolve `event.message.quotedMessageId` to inject that referenced message/file metadata into the Q&A context.

## 4. Domain-Specific Medical & Thai Official Document Rules
- **RAG Document Versioning *(Sprint 2)*:** Support superseding clinical guidelines, SOPs, and MOUs by marking older `KnowledgeChunk` versions `isActive = false`. Inactive records MUST be excluded from AI retrieval answers while preserved in PostgreSQL for historical auditability.
- **EMS Clinical & KPI Rules *(Sprint 3)*:**
  - Support Thai **NIEMS (สพฉ.)** 5 triage acuity levels: `แดง` (Resuscitation/Emergent), `เหลือง` (Urgent), `เขียว` (Semi-urgent), `ขาว` (Non-urgent), and `ดำ` (Deceased).
  - Classify 3 operational shifts accurately across midnight boundaries: `เช้า` (`08:00–16:00`), `บ่าย` (`16:00–24:00`), and `ดึก` (`00:00–08:00`, attributing pre-dawn hours cleanly to the night shift).
  - Track Response Time KPIs while enforcing **Zero-Default Bias**: if `callTime`, `dispatchTime`, or `sceneArrivalTime` is missing from chat reports, store `null` (NEVER default missing durations/timestamps to `0`).
- **Thai Official Correspondence (`ระเบียบงานสารบรรณ`) *(Sprint 5)*:** `doc-worker` MUST generate `.docx` files conforming to Thai government correspondence standards for both `บันทึกข้อความ` (internal memo) and `หนังสือภายนอก` (external official letter), using `TH Sarabun New` 16pt typography and standard official margins.

## 5. Web Dashboard Operational Tools
- **Emergency PHI Purge *(Sprint 3, shared across Sprint 6)*:** Allow `SUPER_ADMIN` and scoped `ADMIN_WHITELIST` to permanently hard-delete accidental PHI leaks—atomically deleting the physical file on disk, the `RawMessage` record, and all linked `KnowledgeChunk` rows—while recording an immutable `AuditLog` entry.
- **AI Extraction Review Queue *(Sprint 3 EMS triage, extended Sprint 6 OCR)*:** Provide a Web Dashboard queue for Admins to inspect, approve, or correct low-confidence AI categorizations or local OCR extractions, recording every correction in `AuditLog`.

## 6. Model & Embedding Flexibility *(Sprint 2)*
- **Editable Model IDs:** Keep Gemini generation model IDs as editable strings (not hardcoded enums) in `AgentConfig`, Zod validation, and Admin UI so newer Google models can be adopted immediately without code deployments. Recommended defaults remain `gemini-2.5-flash-lite`, `gemini-2.5-flash`, and `gemini-2.5-pro`.
- **Standardized Embedding Model & Dimension:** Standardize vector RAG on Google's Paid Tier `gemini-embedding-001` configured with `outputDimensionality: 768` matching PostgreSQL `KnowledgeChunk.embedding vector(768)`. Switching embedding models or vector dimensions requires full re-indexing of all active `KnowledgeChunk` rows (documented in [HANDOVER_MANUAL.md](./HANDOVER_MANUAL.md)).

## 7. Automated Operations
- **Daily Automated PostgreSQL Backup *(Sprint 3)*:** Provide an automated daily `pg_dump` backup script with retention rotation (14–30 days configurable) and clear restore verification steps.
- **Scheduled Lane B PHI Auto-Purge *(Sprint 6)*:** Run a scheduled cleanup job deleting expired encrypted Lane B PHI files (`expiresAt < now()`) from local disk storage and updating `StoredFile` records with an audit trail.

## 8. External Link & Google Drive Ingestion *(Sprint 2 & Sprint 3)*
- **Supported Link Types & Archiving:** Detect URLs shared in active LINE group chats—including Google Drive file links (`drive.google.com`), Google Docs/Sheets/Slides export links (`docs.google.com`), and approved hospital/public guideline URLs. Download or export accessible documents and archive snapshots locally in `StoredFile` + `KnowledgeChunk` with `source_url`, `file_name`, and capture timestamp in `metadataJson` for Zero-Hallucination citations (protecting against link rot or source deletion).
- **Access Modes & Review Queue Flagging:** Support public/anyone-with-link Google Drive shares and optional read-only Google Service Account credentials (configured via environment/settings) for private hospital shared folders. If a shared link returns permission denied (`ACCESS_DENIED`), timeout, or unsupported content, record its status cleanly and surface it in the Admin Review Queue rather than failing silently.
- **SSRF & PDPA Guardrails (Non-Negotiable):**
  - Enforce an explicit domain/protocol allowlist (`https://` only) and validate resolved DNS target IPs to block loopback (`127.0.0.0/8`, `::1`), private RFC-1918 networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata endpoints (`169.254.0.0/16`, `169.254.169.254`), and IPv6 ULA (`fc00::/7`) before opening outbound connections and across any redirects (max redirect hops & request timeout enforced).
  - Restrict maximum downloaded payload size to 20 MB (`MAX_MEDIA_BYTES`).
  - Route extracted text in `LANE_A_STANDARD` groups through the local Regex PII Scrubber before Gemini embedding, and strictly block unredacted external LLM calls on `LANE_B_STRICT_PHI` content (process locally via `doc-worker`, encrypt raw snapshots at rest with AES-256-GCM, and apply 90-day TTL).
