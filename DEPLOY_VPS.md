# DEPLOY_VPS.md — Shared-VPS Deployment & Live Smoke Test Guide

คู่มือสำหรับ **VPS Manager AI** และผู้ดูแลระบบเพื่อนำระบบขึ้นรันบน VPS เดิมร่วมกับโปรเจกต์อื่น (เช่น `openclaw`, `webapp`) แบบแยก Container อิสระ 100% โดย**ไม่ต้องส่ง API Key หรือ LINE Secret ใดๆ ในแชต**

---

## 1. Shared-VPS Isolation Guarantees (ไม่ปนกับ Container เดิม)
- **Isolated Compose Namespace:** `docker-compose.yml` กำหนด `name: er-line-ai` ดังนั้น container, bridge network (`er-line-ai_app-internal`) และ volumes (`er-line-ai_pgdata`, `er-line-ai_app_storage`) จะแยกขาดจาก stack เดิมทั้งหมด
- **Zero Port 80/443 Conflict:** บริการ `caddy` ถูกซ่อนไว้ใน profile `standalone-caddy` ดังนั้น `docker compose up -d --build` จะไม่แย่งพอร์ต `80`/`443` จาก Reverse Proxy เดิมบนเครื่อง
- **Localhost-Only App Port:** Next.js `app` เปิดเฉพาะ `127.0.0.1:${APP_HOST_PORT:-3100}:3000` (ให้ Reverse Proxy หลักของ VPS ชี้เข้ามา) ส่วน `db` และ `doc-worker` ไม่เปิดพอร์ตออกสู่ Host เลย
- **RAM Budget:** จำกัดหน่วยความจำรวม `1,536 MB` (`db: 512m`, `doc-worker: 512m`, `app: 512m`)
- **Two-Tier Zero-Secret Deploy:** `.env` บน VPS ใช้เฉพาะค่าโครงสร้างพื้นฐานที่สุ่มสร้างได้เอง ส่วนความลับภายนอก (`LINE_LOGIN_CHANNEL_ID`, `LINE_LOGIN_CHANNEL_SECRET`, `SUPER_ADMIN_LINE_USER_ID`, `GEMINI_API_KEY`) จะให้เจ้าของระบบกรอกเองผ่าน `https://<APP_DOMAIN>/setup` ด้วย **One-Time Setup Token** (อายุ 60 นาที) แล้วล็อกหน้า `/setup` ถาวร (`404`)

---

## 2. Deployment Steps (คำสั่งสำหรับ VPS Manager AI)

### 2.1 Check Free Port & Clone Repo
```bash
# ตรวจสอบว่าพอร์ต 3100 ว่างอยู่ (หากไม่ว่าง ให้เปลี่ยน APP_HOST_PORT ใน .env)
ss -tlnp | grep 3100 || echo "Port 3100 is free"

sudo mkdir -p /opt/er-line-ai-agent
sudo chown "$USER":"$USER" /opt/er-line-ai-agent
git clone -b main https://github.com/Moggu-hub/Hospital-ER-EMS-Multi-Agent-AI-System.git /opt/er-line-ai-agent
cd /opt/er-line-ai-agent
```

### 2.2 Configure Tier-1 Bootstrap `.env` Securely (No External Secrets Required)
```bash
cp .env.example .env
chmod 600 .env
```
สุ่มสร้างและตั้งค่าต่อไปนี้ลงใน `.env` (เว้นหมวด Tier-2 คอมเมนต์ไว้ตามเดิม เพื่อให้ `/setup` ทำงาน):
- `POSTGRES_USER=er_line_app`, `POSTGRES_DB=er_line_ai`
- `POSTGRES_PASSWORD`: สุ่มตัวอักษร+ตัวเลข 32 ตัว และใส่ค่าเดียวกันลงใน `DATABASE_URL=postgresql://er_line_app:<PASSWORD>@db:5432/er_line_ai`
- `APP_DOMAIN`: ชื่อโดเมนจริง (เฉพาะ hostname เช่น `er-ai.example.com` ห้ามใส่ `https://`)
- `APP_HOST_PORT`: `3100` (หรือพอร์ต localhost ที่ว่าง)
- `APP_ENCRYPTION_KEY`: `openssl rand -hex 32` (ต้องได้ 64 hex chars พอดี)
- `SESSION_SECRET`: `openssl rand -base64 36` (อย่างน้อย 32 ตัวอักษร)

### 2.3 Build, Start, Migrate & Capture One-Time Setup Token
```bash
# 1. Build และรัน db, doc-worker, app (แยกจาก stack เดิม)
docker compose up -d --build

# 2. รัน Prisma migration (สร้าง pgvector extension + ตารางทั้งหมด รวมถึง system_configs)
#    และ seed ข้อมูล ems เริ่มต้น พร้อมพิมพ์ One-Time Setup Token (อายุ 60 นาที)
docker compose --profile tools run --rm migrate

# 3. ตรวจสอบสถานะ container และ health check ภายใน
docker compose ps
curl -fsS http://127.0.0.1:${APP_HOST_PORT:-3100}/api/health
```
- **หาก Setup Token หมดอายุก่อนเจ้าของระบบกรอกเสร็จ (หลังครบ 60 นาที):** ให้ออกรหัสใหม่ด้วย:
  ```bash
  docker compose --profile tools run --rm migrate npm run setup:token
  ```
- *(ทางเลือก: หาก VPS นี้ยังไม่มี Reverse Proxy อยู่เลย และต้องการใช้ Caddy ของโปรเจกต์นี้ ให้คัดลอก `Caddyfile.example` เป็น `Caddyfile` แล้วรัน `docker compose --profile standalone-caddy up -d --build`)*

---

## 3. Host Reverse Proxy HTTPS Configuration
เพิ่ม virtual host สำหรับ `https://<APP_DOMAIN>` ให้ชี้มาที่ `http://127.0.0.1:3100` โดย **ห้ามแก้ไข/บีบอัด request body** เพื่อรักษาความถูกต้องของ `X-Line-Signature`:

### Option A: Caddy (Host or Existing Proxy)
```caddyfile
er-ai.example.com {
	encode gzip
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
		X-Content-Type-Options "nosniff"
		X-Frame-Options "DENY"
		Referrer-Policy "strict-origin-when-cross-origin"
		-Server
	}
	reverse_proxy 127.0.0.1:3100
}
```

### Option B: Nginx (Host Proxy)
```nginx
server {
    listen 443 ssl http2;
    server_name er-ai.example.com;

    # Allow 20 MB LINE media + overhead
    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 4. Live Smoke Test Checklist (เช็ก 5 ข้อให้ผ่านก่อนเริ่ม Sprint 2)

### ข้อ 1: Docker Compose + PostgreSQL (`pgvector`) + `ems` Seed
```bash
docker compose ps
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT extname FROM pg_extension WHERE extname = 'vector';"
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT slug, default_model, is_active FROM agent_configs;"
```
**เกณฑ์ผ่าน:** Container `db`, `doc-worker`, `app` สถานะ `healthy`, พบ extension `vector` และพบแถว `slug = 'ems'`

### ข้อ 2: First-Run Setup Wizard (`/setup`) & Permanent Lock (`404`)
1. เปิด `https://<APP_DOMAIN>/setup`
2. กรอก **One-Time Setup Token**, `LINE_LOGIN_CHANNEL_ID`, `LINE_LOGIN_CHANNEL_SECRET`, `SUPER_ADMIN_LINE_USER_ID` (`U...`), และ Paid-Tier `GEMINI_API_KEY` แล้วกดบันทึก
3. ลองเปิด `https://<APP_DOMAIN>/setup` และ `GET https://<APP_DOMAIN>/api/setup` ซ้ำอีกครั้ง -> **ต้องตอบกลับ `404 Not Found` ถาวร**

### ข้อ 3: HTTPS + LINE Login (`SUPER_ADMIN` Auto-Bootstrap & `PENDING` Gate) + `/admin/settings`
1. ใน LINE Developers Console (LINE Login Channel) ตั้ง Callback URL เป็น `https://<APP_DOMAIN>/api/auth/line/callback`
2. เปิด `https://<APP_DOMAIN>/login` (ต้องไม่มีกล่อง DEV Login ปรากฏ และ `/api/auth/dev-login` ต้องตอบ `404`)
3. ล็อกอินด้วยบัญชี LINE ของคุณหมอ -> ระบบต้องตั้งสิทธิ์เป็น `SUPER_ADMIN` (`ACTIVE`) และพาเข้าหน้า `/admin/users` อัตโนมัติ
4. เปิดหน้า `/admin/settings` -> ต้องแสดงสถานะ `Encrypted DB (AES-256-GCM)` พร้อมคีย์แบบปิดบัง (Masked) และสามารถหมุนเปลี่ยนคีย์หรือปรับงบประมาณได้โดยไม่ต้องแก้ `.env`
5. ลองล็อกอินด้วยบัญชี LINE อีกบัญชี -> ระบบต้องพาไปหน้า `/pending` ("รอผู้ดูแลระบบอนุมัติสิทธิ์การเข้าใช้งาน")

### ข้อ 4: เพิ่ม LINE OA แรก + Auto-Discovery กลุ่มทดสอบ
1. ในหน้า `/admin/agents` เพิ่ม LINE OA Bot (เช่น `botSlug = ems-test`) กรอก Channel ID / Secret / Access Token
2. ใน LINE Developers Console (Messaging API Channel) ตั้ง Webhook URL เป็น `https://<APP_DOMAIN>/api/webhooks/line/ems-test` กด Verify ให้ผ่าน แล้วเปิด **Use webhook** และ **Allow bot to join group chats**
3. เชิญบอทเข้ากลุ่ม LINE ทดสอบ แล้วส่งข้อความ 1 ครั้ง
4. รีเฟรชหน้า `/admin/agents` -> กลุ่มทดสอบต้องปรากฏขึ้นในสถานะปิดรับข้อมูล (`isActive = false`) จากนั้นกดเลือก Agent `ems`, เลือก `LANE_A_STANDARD` และกดเปิดใช้งาน (`เปิดรับข้อมูล`) + บันทึก

### ข้อ 5: ทดสอบ Webhook บันทึกข้อความ + ดาวน์โหลดรูปภาพลงดิสก์ VPS
1. ส่งข้อความ 1 ข้อความ และส่งรูปภาพ 1 รูปในกลุ่มทดสอบ
2. ตรวจสอบฐานข้อมูลและไฟล์จริงบน volume:
```bash
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT message_type, is_noise, triage_status FROM raw_messages ORDER BY created_at DESC LIMIT 5;"
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT file_name, mime_type, is_encrypted_phi, storage_path FROM stored_files ORDER BY created_at DESC LIMIT 5;"
docker compose exec app ls -la /app/storage/uploads
```
**เกณฑ์ผ่าน:** พบแถวใน `raw_messages`, พบแถวใน `stored_files` และพบไฟล์รูปจริงอยู่ใน `/app/storage/uploads/`

---

## 5. Rollback / Troubleshooting
- ดู logs หาก webhook error: `docker compose logs -f app`
- อัปเดตโค้ดใหม่จาก GitHub: `git pull && docker compose up -d --build && docker compose --profile tools run --rm migrate`
- ไม่กระทบ `openclaw` / `webapp` แน่นอน ตราบใดที่ไม่มีการแก้ reverse proxy config ของโดเมนเดิม
