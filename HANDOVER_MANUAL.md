# HANDOVER_MANUAL.md — Operations, Setup & Recovery Guide

## 1. Prerequisites
- **Local Development:** Node.js 22+ (`v24` verified), npm 11+, Python 3.11+, Git
- **Production / VPS Deployment:** Docker Engine + Docker Compose v2, a domain pointing to the VPS (ports `80` and `443` open for Caddy automatic HTTPS), and at least 2 GB RAM (compose limits total container RAM to ~1.66 GB).
- **Windows PowerShell Note:** If Windows Execution Policy blocks `npm.ps1`, run **`npm.cmd`** and **`npx.cmd`** (e.g., `npm.cmd run verify`).

## 2. Environment Variables (`.env.example`)
Copy `.env.example` to `.env` (NEVER commit `.env` to Git):
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`: PostgreSQL 16 connection string. Inside Docker Compose, host is `db`; for local DB outside Docker, use `localhost`.
- `APP_DOMAIN`: Public HTTPS hostname for Caddy (used for LINE Webhook & LINE Login callback URLs).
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
1. Prepare `.env` from `.env.example` and `Caddyfile` from `Caddyfile.example`.
2. Build and start all services:
   ```bash
   docker compose up -d --build
   ```
3. Verify container health (`db`, `doc-worker`, `app`, `caddy`):
   ```bash
   docker compose ps
   ```
4. Apply Prisma migrations on first deploy or schema update from CI or a host connected to the database network:
   ```bash
   npx prisma migrate deploy
   ```

## 5. PostgreSQL Backup & Restore
`db` is NOT exposed on a public host port; run backup/restore via `docker compose exec`:
- **Backup (compressed custom format):**
  ```bash
  mkdir -p backups
  docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "backups/er_line_$(date +%Y%m%d_%H%M%S).dump"
  ```
- **Restore:**
  ```bash
  docker compose exec -T db pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < backups/your_backup.dump
  ```

## 6. Troubleshooting
- **`npm` blocked on Windows PowerShell:** Use `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.
- **LINE Webhook returns `401`:** Verify raw-body `X-Line-Signature` matches the decrypted `LineBot` channel secret and Caddy forwards the exact request body.
- **`doc-worker` unreachable from `app`:** Ensure both containers share the internal Docker network (`app-internal`) and `DOC_WORKER_URL=http://doc-worker:8000` is set.
- **Secret scan failure:** Remove any `.env` files accidentally placed in tracked paths or hardcoded API keys/tokens before committing.
