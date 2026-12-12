// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

export interface SecretFinding {
  filePath: string;
  line: number;
  rule: string;
  message: string;
}

export interface ScanEntry {
  filePath: string;
  content: string;
}

interface SecretRule {
  id: string;
  pattern: RegExp;
  message: string;
}

const SECRET_RULES: readonly SecretRule[] = [
  {
    id: "google-api-key",
    pattern: /AIza[0-9A-Za-z_-]{35}/,
    message: "Potential Google / Gemini API key detected",
  },
  {
    id: "private-key-header",
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
    message: "Private key material detected",
  },
  {
    id: "github-pat",
    pattern: /gh[pousr]_[0-9A-Za-z]{30,}/,
    message: "Potential GitHub personal access token detected",
  },
  {
    id: "aws-access-key",
    pattern: /AKIA[0-9A-Z]{16}/,
    message: "Potential AWS access key ID detected",
  },
  {
    id: "openai-key",
    pattern: /sk-[0-9A-Za-z]{20,}/,
    message: "Potential API secret key detected",
  },
  {
    id: "slack-token",
    pattern: /xox[baprs]-[0-9A-Za-z-]{10,}/,
    message: "Potential Slack token detected",
  },
];

function isForbiddenEnvPath(filePath: string): boolean {
  const normalized = filePath.replaceAll("\\", "/");
  const baseName = normalized.split("/").pop() ?? normalized;
  if (!baseName.startsWith(".env")) {
    return false;
  }
  return baseName !== ".env.example";
}

export function scanFilePaths(filePaths: readonly string[]): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const filePath of filePaths) {
    if (isForbiddenEnvPath(filePath)) {
      findings.push({
        filePath,
        line: 1,
        rule: "forbidden-env-file",
        message: "Environment file must never be committed or staged",
      });
    }
  }
  return findings;
}

export function scanFileContent(
  filePath: string,
  content: string,
): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const lines = content.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const lineText = lines.at(index) ?? "";
    for (const rule of SECRET_RULES) {
      if (rule.pattern.test(lineText)) {
        findings.push({
          filePath,
          line: index + 1,
          rule: rule.id,
          message: rule.message,
        });
      }
    }
  }

  return findings;
}

export function scanEntries(entries: readonly ScanEntry[]): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const entry of entries) {
    findings.push(...scanFileContent(entry.filePath, entry.content));
  }
  return findings;
}
