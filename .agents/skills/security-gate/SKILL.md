---
name: security-gate
description: >-
  Use before finalizing any auth, webhook, database, AI/LLM, file-handling, or
  export feature to verify OWASP Web Top 10, OWASP LLM Top 10, OWASP ASVS Level 2,
  and Thailand PDPA Section 26 compliance.
---

# Security & PDPA Compliance Gate

## 1. Zero-Trust Auth, RBAC & IDOR Prevention
- Web users authenticate via LINE Login; new accounts MUST default to `status = PENDING` with zero data access until `SUPER_ADMIN` approves.
- Every API route and server action MUST verify the signed `HttpOnly`, `Secure`, `SameSite=Lax` session and validate `UserAgentScope` server-side.
- NEVER trust client-supplied `role`, `userId`, or `agentId`.
- Every DB mutation by `ADMIN_WHITELIST` or `SUPER_ADMIN` MUST atomically write an immutable `AuditLog` record.
- Never dump DB exports into LINE groups; issue a 15-minute `ExportToken` bound to the requesting Admin's `lineUserId`.

## 2. Cryptography, Webhooks & Secrets
- Validate `X-Line-Signature` (HMAC-SHA256 on raw request body with `crypto.timingSafeEqual`) on every LINE Webhook; return `401` on mismatch.
- Encrypt `LineBot.channelSecret` and `LineBot.accessToken` with **AES-256-GCM** using `APP_ENCRYPTION_KEY`.
- Never commit `.env*` files (except `.env.example`), API keys, or patient data. Never suppress security lint rules (`eslint-disable`).

## 3. Dual-Lane PDPA (Section 26) & LLM Guardrails
- **Lane A (`LANE_A_STANDARD`):** Scrub Thai 13-digit National IDs, phone numbers, and HN patterns locally before sending text to Gemini.
- **Lane B (`LANE_B_STRICT_PHI`):** NEVER send raw images or unredacted text to external Cloud APIs. Process locally in stateless `doc-worker`, encrypt raw files at rest, and enforce auto-purge TTL (`expiresAt`).
- Wrap untrusted LINE chat content in strict XML delimiters separate from system instructions.
- AI SQL tools MUST be read-only (`SELECT` only) and strictly scoped to the active `agentId`/`lineGroupId`.
- Enforce Zero-Hallucination Citation Rule and Gemini monthly spend caps (`BUDGET_SOFT_LIMIT_THB`, `BUDGET_HARD_LIMIT_THB`).

## 4. Gate Command
Execute `npm.cmd run verify` (or `npm run verify` on Linux) and confirm 0 errors, 0 ESLint warnings, 0 leaked secrets, and 0 high/critical npm audit findings.
