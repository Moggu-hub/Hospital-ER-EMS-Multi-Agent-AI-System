// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { execFileSync } from "node:child_process";
import { existsSync, globSync, openAsBlob } from "node:fs";
import path from "node:path";
import {
  scanFileContent,
  scanFilePaths,
  type SecretFinding,
} from "../src/lib/security/secret-scanner";

const IGNORED_SEGMENTS = new Set([
  ".git",
  ".next",
  "node_modules",
  "coverage",
  "dist",
  "build",
  "out",
  ".venv",
  "__pycache__",
  "generated",
]);

const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".mts",
  ".cjs",
  ".json",
  ".md",
  ".yml",
  ".yaml",
  ".py",
  ".prisma",
  ".toml",
  ".txt",
  ".css",
  ".example",
  "",
]);

function collectCandidatePaths(rootDir: string): string[] {
  if (existsSync(".git")) {
    const output = execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard"],
      { cwd: rootDir, encoding: "utf8" },
    );
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }

  return globSync(["**/*", "**/.*"], {
    cwd: rootDir,
    withFileTypes: false,
    exclude: (entryPath: string) =>
      entryPath
        .replaceAll("\\", "/")
        .split("/")
        .some((segment) => IGNORED_SEGMENTS.has(segment)),
  });
}

function shouldReadContent(relativePath: string): boolean {
  const normalized = relativePath.replaceAll("\\", "/");
  if (normalized.split("/").some((segment) => IGNORED_SEGMENTS.has(segment))) {
    return false;
  }
  const ext = path.extname(normalized).toLowerCase();
  return TEXT_EXTENSIONS.has(ext);
}

function resolveInsideRoot(rootDir: string, relativePath: string): string | null {
  const resolved = path.resolve(rootDir, relativePath);
  const prefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  return resolved.startsWith(prefix) ? resolved : null;
}

async function scanFileAtPath(
  rootDir: string,
  relativePath: string,
): Promise<SecretFinding[]> {
  if (!shouldReadContent(relativePath)) {
    return [];
  }
  const targetPath = resolveInsideRoot(rootDir, relativePath);
  if (!targetPath) {
    return [];
  }

  try {
    const blob = await openAsBlob(targetPath);
    if (blob.size > 1_000_000) {
      return [];
    }
    return scanFileContent(relativePath, await blob.text());
  } catch {
    return [];
  }
}

async function runSecretScan(): Promise<void> {
  const rootDir = path.resolve(process.cwd());
  const candidates = collectCandidatePaths(rootDir);
  const findings: SecretFinding[] = [...scanFilePaths(candidates)];

  for (const relativePath of candidates) {
    findings.push(...(await scanFileAtPath(rootDir, relativePath)));
  }

  if (findings.length > 0) {
    for (const finding of findings) {
      console.error(
        `[SECRET SCAN FAIL] ${finding.filePath}:${finding.line} (${finding.rule}) - ${finding.message}`,
      );
    }
    process.exitCode = 1;
    return;
  }

  console.log(`Secret scan passed (${candidates.length} paths checked).`);
}

void runSecretScan();
