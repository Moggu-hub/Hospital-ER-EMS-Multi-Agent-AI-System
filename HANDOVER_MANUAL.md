# HANDOVER_MANUAL.md — Operations, Setup & Recovery Guide

## 1. Prerequisites
- **Local Development:** Node.js 22+ (`v24` verified), npm 11+, Python 3.11+, Git
- **Production / VPS Deployment:** Docker Engine + Docker Compose v2, a domain pointing to the VPS (ports `80` and `443` open for Caddy automatic HTTPS), and at least 2 GB RAM (compose limits total container RAM to ~1.66 GB).
- **Windows PowerShell Note:** If Windows Execution Policy blocks `npm.ps1`, run **`npm.cmd`** and **`npx.cmd`** (e.g., `npm.cmd run verify`).

## 2. Environment Variables (`.env.example`)
Copy `.env.example` to `.env` (NEVER commit `.env` to Git):
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`: PostgreSQL 16 connection string. Inside Docker Compose, host is `db`; for local DB outside Docker, use `localhost`.
- `APP_DOMAIN`: Public HTTPS hostname for Caddy/Nginx (used for LINE Webhook & LINE Login callback URLs).
- `APP_HOST_PORT`: Localhost port (`127.0.0.1:<port>`) bound on the VPS host for reverse proxy forwarding (default `3100`).
- `APP_ENCRYPTION_KEY`: 64-character hex string (32 bytes) used for AES-256-GCM encryption of LINE channel secrets/tokens in DB.
  Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `SESSION_SECRET`: Minimum 32-character random secret for signing session cookies.
- `LINE_LOGIN_CHANNEL_ID` & `LINE_LOGIN_CHANNEL_SECRET`: From LINE Developers Console (LINE Login channel).
- `SUPER_ADMIN_LINE_USER_ID`: Physician owner's LINE User ID (`U...`) bootstrapped as `SUPER_ADMIN`.
- `GEMINI_API_KEY`: Paid Tier Google Gen AI API key (never free-tier or unofficial wrappers).
- `BUDGET_SOFT_LIMIT_THB` / `BUDGET_HARD_LIMIT_THB`: Monthly spend limits in THB (default `1200` / `2000`).
- `DOC_WORKER_URL`: Internal FastAPI URL (default `http://doc-worker:8000`).

## 3. Running Verification Gate (`npm run verify`)
Always verify before deploying or ending a sprint:
- Linux/macOS:
  ```bash
  npm run verify
  ```
- Windows PowerShell:
  ```powershell
  npm.cmd run verify
  ```
- Validate Prisma schema: `npm.cmd run db:validate`
- Run `doc-worker` tests (Windows):
  ```powershell
  doc-worker\.venv\Scripts\python.exe -m pytest doc-worker/tests -v
  ```
  (Linux/macOS: `doc-worker/.venv/bin/pytest doc-worker/tests -v`)

## 4. Docker Compose Startup (VPS)
> สำหรับการติดตั้งบน VPS ที่รันบริการอื่นอยู่แล้ว (เช่น `openclaw`, `webapp`) ให้ทำตามขั้นตอนแยก Container และ Reverse Proxy ใน [DEPLOY_VPS.md](./DEPLOY_VPS.md)

1. Prepare `.env` from `.env.example` (set `APP_HOST_PORT=3100`).
2. Build and start isolated stack (`er-line-ai` project, binding `app` to `127.0.0.1:3100`):
   ```bash
   docker compose up -d --build
   ```
   *(If no host proxy exists and you want bundled Caddy on ports `80`/`443`, copy `Caddyfile.example` to `Caddyfile` and run `docker compose --profile standalone-caddy up -d --build`.)*
3. Verify container health (`db`, `doc-worker`, `app`):
   ```bash
   docker compose ps
   ```
4. Apply Prisma migrations (`pgvector` + tables) and seed the initial `ems` AgentConfig and `SUPER_ADMIN` user:
   ```bash
   docker compose --profile tools run --rm migrate
   ```

## 5. LINE Developers Console Setup (สำหรับคุณหมอ / ผู้ดูแลระบบ)
1. **LINE Login Channel (สำหรับเข้าสู่ระบบ Web Dashboard):**
   - สร้าง Channel ประเภท **LINE Login** ใน LINE Developers Console
   - นำ **Channel ID** และ **Channel Secret** ใส่ใน `.env` (`LINE_LOGIN_CHANNEL_ID`, `LINE_LOGIN_CHANNEL_SECRET`)
   - ตั้งค่า **Callback URL** เป็น: `https://<APP_DOMAIN>/api/auth/line/callback`
   - ใส่ LINE User ID ของคุณหมอ (`U...`) ลงใน `SUPER_ADMIN_LINE_USER_ID` เพื่อให้ระบบเลื่อนสิทธิ์เป็น `SUPER_ADMIN` อัตโนมัติเมื่อล็อกอินครั้งแรก
2. **Messaging API OA Channels (บอทสำหรับแต่ละกลุ่ม/หน่วยงาน):**
   - สร้าง Messaging API Channel (เช่น EMS, ER, Refer) แล้วเข้าไปที่หน้าเว็บ `/admin/agents` ด้วยบัญชี `SUPER_ADMIN`
   - กรอก `botSlug` (เช่น `ems-oa`), `Channel ID`, `Channel Secret` และ `Channel Access Token` — ระบบจะเข้ารหัส AES-256-GCM ก่อนบันทึกลงฐานข้อมูล
   - นำ **Webhook URL** ไปตั้งใน LINE Developers Console: `https://<APP_DOMAIN>/api/webhooks/line/<botSlug>`
   - เปิด **Use webhook** และเปิด **Allow bot to join group chats**
   - เมื่อเชิญบอทเข้ากลุ่ม LINE กลุ่มใหม่จะปรากฏในหน้า `/admin/agents` โดยปิดรับข้อมูลไว้ก่อนอัตโนมัติ (Zero-Trust) จนกว่า `SUPER_ADMIN` จะกดเปิดใช้งาน เลือก Agent และเลือกนโยบาย `LANE_A_STANDARD` หรือ `LANE_B_STRICT_PHI`
3. **ความปลอดภัยในโหมด Production:**
   - หน้า `/login` ในโหมดพัฒนาจะมีกล่องทดสอบ `DEV Login` ให้จำลองผู้ใช้ แต่เมื่อรันแบบ `NODE_ENV=production` ระบบจะซ่อนกล่องทดสอบและปิด endpoint `/api/auth/dev-login` (ตอบกลับ `404`) โดยสมบูรณ์

## 6. AI Models & Embedding Management
- **Editable Gemini Model IDs:** Generation models on `AgentConfig.defaultModel` are configurable strings (defaults: `gemini-2.5-flash-lite` for background triage, `gemini-2.5-flash` for Q&A, `gemini-2.5-pro` for official Thai `.docx` drafting) so newer Google models can be adopted via `/admin/agents` without code deployments.
- **Standardized Embedding Model (`vector(768)`):** Vector RAG standardizes on `gemini-embedding-001` with `outputDimensionality: 768` matching PostgreSQL `KnowledgeChunk.embedding`.
  > **Important:** Never mix embeddings from different models in the same `KnowledgeChunk.embedding` column. If you ever switch embedding models, you MUST re-index all active `KnowledgeChunk` records.

## 7. PostgreSQL Backup, Restore & Retention
`db` is NOT exposed on a public host port; run backup/restore via `docker compose exec` (automated daily backup with 14–30 day retention rotation scheduled in Sprint 3; automated Lane B PHI TTL purge scheduled in Sprint 6):
- **Manual Backup (compressed custom format):**
  ```bash
  mkdir -p backups
  docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "backups/er_line_$(date +%Y%m%d_%H%M%S).dump"
  ```
- **Restore:**
  ```bash
  docker compose exec -T db pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < backups/your_backup.dump
  ```

## 8. Troubleshooting
- **`npm` blocked on Windows PowerShell:** Use `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.
- **LINE Webhook returns `401`:** Verify raw-body `X-Line-Signature` matches the decrypted `LineBot` channel secret and Caddy forwards the exact request body.
- **`doc-worker` unreachable from `app`:** Ensure both containers share the internal Docker network (`app-internal`) and `DOC_WORKER_URL=http://doc-worker:8000` is set.
- **Secret scan failure:** Remove any `.env` files accidentally placed in tracked paths or hardcoded API keys/tokens before committing.
