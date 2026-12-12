# Security & PDPA Vulnerability Reporting Policy (นโยบายความปลอดภัยและการแจ้งช่องโหว่)

## 1. Reporting a Vulnerability or PHI Exposure (ห้ามเปิด Public Issue)
If you discover a security vulnerability, authentication bypass, IDOR flaw, secret leak, or accidental Protected Health Information (PHI) / PDPA compliance gap:

- **DO NOT open a public GitHub Issue, Pull Request, or public discussion.**
- **Report Privately via:**
  - **GitHub Private Vulnerability Reporting** (Security tab -> *Report a vulnerability* once enabled on the repository), OR
  - **Direct Email:** `pittayut125@gmail.com` with subject `[SECURITY] ER Line AI Agent — <brief summary>`.

Please include steps to reproduce, affected file/route, and potential impact. Do **NOT** attach real patient data or live production credentials in any report. We aim to acknowledge reports within 48 hours and coordinate remediation before public disclosure.

---

## 2. Core Security & PDPA Section 26 Architecture
This system enforces defense-in-depth aligned with **OWASP Web Top 10**, **OWASP Top 10 for LLM Applications**, **OWASP ASVS Level 2**, and **Thailand PDPA Section 26**:

1. **Zero-Trust Auth & RBAC:** LINE Login OAuth 2.0 with CSRF `state`, HMAC-SHA256 signed `HttpOnly` / `SameSite=Lax` cookies (`Secure` in production), default `PENDING` gate with zero data access until approved by `SUPER_ADMIN`, and server-side `UserAgentScope` checks on every route/action.
2. **Cryptography at Rest & Webhook Integrity:** AES-256-GCM encryption (`APP_ENCRYPTION_KEY`) for all LINE OA secrets/tokens and `LANE_B_STRICT_PHI` media/text; raw-body HMAC-SHA256 `X-Line-Signature` verification using `crypto.timingSafeEqual`.
3. **Immutable Audit & Safe Exports:** Transactional append-only `AuditLog` for every privileged mutation; SHA-256 hashed One-Time Export Tokens (15-minute TTL, user-bound) instead of dumping databases into LINE groups.
4. **Dual-Lane PDPA & LLM Isolation:**
   - **Lane A (`LANE_A_STANDARD`):** Local Regex PII scrubber before external Gemini API calls.
   - **Lane B (`LANE_B_STRICT_PHI`):** Zero external Cloud AI exposure of unredacted text/images; local stateless `doc-worker` processing, AES-256-GCM storage, and 90-day auto-purge TTL.
   - Strict XML prompt separation, read-only agent-scoped SQL tools, Zero-Hallucination citation requirement, and monthly THB Budget Guard.
5. **Automated Gate:** Every change must pass `npm run verify` (`tsc --noEmit`, `eslint --max-warnings=0` with `eslint-plugin-security`, `vitest`, `secret-scan.ts`, `npm audit --audit-level=high`).

---

## 3. Contributor & Operator Rules
- **NEVER commit `.env`, `.env.local`, API keys, LINE tokens, SSL certificates, database dumps, or real patient records to Git.**
- Keep `db` (`pgvector`) and `doc-worker` strictly on private internal Docker networks with zero public ports exposed.
- On shared VPS hosts, bind Next.js strictly to `127.0.0.1` behind an HTTPS reverse proxy that forwards raw bodies intact for `X-Line-Signature` verification.
