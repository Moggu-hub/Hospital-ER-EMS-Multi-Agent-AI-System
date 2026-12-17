import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REQUIRED_MODELS = [
  "User",
  "AgentConfig",
  "UserAgentScope",
  "LineBot",
  "LineGroup",
  "RawMessage",
  "StoredFile",
  "KnowledgeChunk",
  "EmsOperation",
  "EmsIncident",
  "EmsResource",
  "AuditLog",
  "ExportToken",
  "ApiUsageLog",
  "SystemConfig",
] as const;

describe("Prisma schema", () => {
  it("contains pgvector support and all core + EMS Phase 1 models", () => {
    const schema = fs.readFileSync("prisma/schema.prisma", "utf8");

    expect(schema).toContain("extensions = [vector]");
    expect(schema).toContain('Unsupported("vector(768)")');

    for (const modelName of REQUIRED_MODELS) {
      expect(schema).toContain(`model ${modelName} {`);
    }
  });

  it("validates cleanly via Prisma CLI", () => {
    const prismaCli = path.resolve(
      process.cwd(),
      "node_modules",
      "prisma",
      "build",
      "index.js",
    );

    const output = execFileSync(process.execPath, [prismaCli, "validate"], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL:
          "postgresql://test_user:test_pass@localhost:5432/test_db",
      },
      encoding: "utf8",
    });

    expect(output).toContain("is valid");
  }, 15_000);
});
