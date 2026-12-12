---
name: tdd-workflow
description: >-
  Use for every feature, utility, API route, or bug fix to enforce the mandatory
  Red-Green-Refactor TDD workflow, clean modular TypeScript/Python structure,
  WHY-only comments, and the required Thai Verification Report.
---

# Mandatory TDD & Refactoring Workflow

## 1. Red -> Green -> Refactor Loop
Never write production code before a failing test exists for that behavior:
1. **RED:** Write a focused unit or integration test in `tests/*.test.ts` (Next.js/TS) or `doc-worker/tests/test_*.py` (Python). Run the test and confirm it fails for the expected reason.
2. **GREEN:** Write the minimal, clean code needed to make the test pass. Re-run the test to confirm green.
3. **REFACTOR:** Improve structure while keeping tests green:
   - Target under 40–50 lines per function; extract pure helper functions.
   - Separate routes/controllers, services, DB repositories, and prompt templates.
   - Remove dead code, unused imports, duplication (DRY), and any `any` types.
   - Re-run the full verification gate.

## 2. Commenting Discipline (Strict)
- Write short 1–2 line comments **ONLY** to explain **WHY** (PDPA boundary, LINE API constraint, RBAC security invariant, medical KPI nuance).
- **FORBIDDEN:** Syntax narration (`// Map items`), redundant property comments, or multi-line JSDoc blocks.

## 3. Commands
- Run targeted Vitest file: `npm.cmd run test -- tests/<file>.test.ts` (use `npm` on Linux)
- Run full verification gate: `npm.cmd run verify`
- Run `doc-worker` Pytest: `doc-worker/.venv/Scripts/python.exe -m pytest doc-worker/tests -v`

## 4. Required Output to Owner
Always finish with a concise **Verification Report in Thai**:
1. สิ่งที่สร้างหรือแก้ไขในรอบนี้
2. ผลการตรวจสอบอัตโนมัติ (Pass/Fail counts ของ `typecheck`, `lint`, `test`, `security:secrets`, `audit`, `pytest`)
3. ขั้นตอนที่เจ้าของโปรเจกต์ต้องทำต่อ หรือค่า `.env` ที่ต้องเตรียม
