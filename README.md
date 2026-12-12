# Hospital ER/EMS Multi-Agent AI System

> **ระบบผู้ช่วย AI แบบ Multi-Agent สำหรับกลุ่มงานอุบัติเหตุ-ฉุกเฉิน (ER) และบริการการแพทย์ฉุกเฉิน (EMS)**  
> เชื่อมต่อ **LINE Official Accounts (Multi-OA)**, **PostgreSQL 16 + `pgvector`**, **Stateless Python `doc-worker`**, และ **Next.js RBAC Web Dashboard** โดยออกแบบให้ประหยัดทรัพยากร (รันบน VPS เดิมร่วมกับบริการอื่นได้ด้วย RAM รวม < 1.8 GB) และคำนึงถึงความปลอดภัยตาม **OWASP** และ **PDPA มาตรา 26**

---

## Key Capabilities & Architecture

- **Multi-Agent Plugin Architecture:** แยกการทำงานของแต่ละหน่วยงานเป็นอิสระผ่าน Agent Registry (`src/agents/registry.ts`) ได้แก่ **EMS**, **ER**, **Stats & Official Docs**, และ **Refer Center** (เพิ่ม Agent ใหม่ได้โดยไม่กระทบระบบเดิม)
- **Zero-Trust Auth & RBAC:** ยืนยันตัวตนผ่าน LINE Login พร้อมด่าน **Pending Gate** (ผู้เข้าใช้ใหม่ไม่มีสิทธิ์เข้าถึงข้อมูลจนกว่า `SUPER_ADMIN` จะอนุมัติ), ตรวจสิทธิ์ทุก API ฝั่ง Server ป้องกัน IDOR และบันทึก **Immutable `AuditLog`** ทุกการแก้ไข
- **Multi-OA LINE Webhook & Media Preservation:** ตรวจลายเซ็น `X-Line-Signature` แบบ Timing-Safe, กรองข้อความ Noise, แยกนโยบาย **Dual-Lane PDPA** (`LANE_A_STANDARD` / `LANE_B_STRICT_PHI`), ดาวน์โหลดไฟล์และรูปภาพเก็บทันทีก่อนลิงก์ LINE หมดอายุ พร้อมเข้ารหัส AES-256-GCM สำหรับ Lane B
- **Cost & AI Governance:** ใช้ Official Google Gen AI SDK (`@google/genai` Paid Tier), แยกคำสั่งระบบด้วย XML Delimiters, บังคับอ้างอิงแหล่งที่มา (Zero-Hallucination Citation) และคุมงบประมาณรายเดือนอัตโนมัติ (Soft Alert 1,200 / Hard Limit 2,000 บาท/เดือน)
- **Stateless `doc-worker` Sidecar:** บริการ Python FastAPI แยกอิสระ (ไม่เชื่อมต่อ PostgreSQL โดยตรง) สำหรับสกัดข้อความเอกสาร, Local Thai OCR + PHI Redaction และสร้างเอกสารราชการ `.docx`

---

## Project Roadmap Status

- [x] **Sprint 0:** Foundation, Governance Docs, Docker/Caddy Stack, Prisma + `pgvector` Schema, Security Verify Harness
- [x] **Sprint 1:** LINE Login + Pending Gate, RBAC/IDOR Protection, AES-256-GCM Crypto, Immutable AuditLog, Multi-OA Webhook, Budget Guard & Thai Admin Dashboard
- [ ] **Sprint 2:** `doc-worker` Extraction + Regex PII Scrubber + Hybrid Vector/FTS RAG + Google Drive / Link Archiving
- [ ] **Sprint 3:** EMS Agent v1 (Auto-Triage 5 หมวด, NIEMS Acuity & 3 Shifts KPI, `@mention` Q&A via Reply API, Emergency PHI Purge, Review Queue, Daily Backup)
- [ ] **Sprint 4:** ER Service Agent (Plugin #2)
- [ ] **Sprint 5:** Stats & Official Docs Agent (Plugin #3 — Cross-Agent Read Scope & Thai Official `.docx` ระเบียบงานสารบรรณ)
- [ ] **Sprint 6:** Refer Center Agent (Plugin #4 — Strict Lane B Local Thai OCR + PHI Redaction + Scheduled TTL Auto-Purge)

---

## Quick Links

- [DEPLOY_VPS.md](./DEPLOY_VPS.md) — คู่มือติดตั้งและแยก Container บน VPS ร่วม (Shared-VPS) และ 4-Point Live Smoke Test
- [HANDOVER_MANUAL.md](./HANDOVER_MANUAL.md) — การตั้งค่า `.env`, LINE Developers Console, Backup/Restore และ AI Models
- [PROJECT_RULES.md](./PROJECT_RULES.md) — กฎการพัฒนา (Strict TDD, Security/PDPA, Commenting Discipline)
- [REQUIREMENTS_SPEC.md](./REQUIREMENTS_SPEC.md) — ข้อกำหนดเชิงคลินิก, สิทธิ์กลุ่ม LINE vs Web, LINE Reply API และ Google Drive Links
- [PROJECT_PLANS.md](./PROJECT_PLANS.md) — แผนงาน Sprint 0–6 และ Architecture Decision Records (ADRs)

---

## Verification

```bash
# Linux / macOS
npm run verify
npm run build

# Windows PowerShell (when npm.ps1 execution policy is restricted)
npm.cmd run verify
npm.cmd run build
```

---

## License, Attribution & Medical Disclaimer

> **NOT A CERTIFIED MEDICAL DEVICE / ไม่ใช่เครื่องมือแพทย์ที่ผ่านการรับรอง**  
> ซอฟต์แวร์นี้พัฒนาขึ้นเพื่อช่วยจัดการความรู้ งานเอกสาร และสถิติปฏิบัติการในหน่วยงาน ER/EMS เท่านั้น **ไม่ได้ผ่านการรับรองจาก อย. ไทย (Thai FDA), US FDA หรือ EU MDR** และ**ห้ามใช้ทดแทนดุลยพินิจทางคลินิกของแพทย์หรือบุคลากรทางการแพทย์** รายละเอียดทั้งหมดอ่านได้ใน [DISCLAIMER.md](./DISCLAIMER.md)

- **License:** เผยแพร่ภายใต้สัญญาอนุญาต **Apache License, Version 2.0** ดูข้อความฉบับเต็มได้ที่ [LICENSE](./LICENSE)
- **Attribution & Third-Party Notices:** เจ้าของลิขสิทธิ์ **Copyright 2026 Pittayut Jansutjawan** ดูรายการซอฟต์แวร์ภายนอกและเครื่องหมายการค้าใน [NOTICE](./NOTICE)
- **Medical & PDPA Disclaimer:** อ่านข้อจำกัดความรับผิดชอบทางการแพทย์และหน้าที่ผู้ควบคุมข้อมูลส่วนบุคคล (PDPA มาตรา 26) ใน [DISCLAIMER.md](./DISCLAIMER.md)
- **Security Policy:** หากพบช่องโหว่หรือปัญหาข้อมูลรั่วไหล กรุณาแจ้งแบบเป็นความลับตามขั้นตอนใน [SECURITY.md](./SECURITY.md) (ห้ามเปิด Public Issue)
