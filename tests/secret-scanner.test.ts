import { describe, expect, it } from "vitest";
import {
  scanEntries,
  scanFileContent,
  scanFilePaths,
} from "@/lib/security/secret-scanner";

describe("Secret scanner", () => {
  it("passes clean source code and .env.example placeholders", () => {
    const cleanSource = [
      'const key = process.env.GEMINI_API_KEY ?? "";',
      "GEMINI_API_KEY=replace_with_paid_tier_gemini_api_key",
      "APP_ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000",
    ].join("\n");

    expect(scanFileContent("src/lib/example.ts", cleanSource)).toEqual([]);
  });

  it("catches a mock leaked Google/Gemini API key with line and rule", () => {
    const mockGoogleKey = ["AIza", "SyMockLeakedKey1234567890abcdefghijk"].join(
      "",
    );
    const content = `const ok = true;\nconst geminiKey = "${mockGoogleKey}";\n`;

    const findings = scanFileContent("src/leaked.ts", content);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.filePath).toBe("src/leaked.ts");
    expect(findings[0]?.line).toBe(2);
    expect(findings[0]?.rule).toBe("google-api-key");
  });

  it("catches private key headers and hardcoded secret tokens", () => {
    const pemHeader = ["-----BEGIN ", "RSA PRIVATE KEY-----"].join("");
    const tokenValue = ["ghp_", "mockTokenValue1234567890abcdef123456"].join(
      "",
    );
    const findings = scanEntries([
      { filePath: "certs/dev.txt", content: pemHeader },
      { filePath: "src/token.ts", content: `export const t = "${tokenValue}";` },
    ]);

    expect(findings).toHaveLength(2);
    expect(findings.map((item) => item.rule)).toEqual([
      "private-key-header",
      "github-pat",
    ]);
  });

  it("flags committed .env files while allowing .env.example", () => {
    const findings = scanFilePaths([
      ".env.example",
      "src/app/page.tsx",
      ".env",
      ".env.local",
    ]);

    expect(findings.map((item) => item.filePath)).toEqual([
      ".env",
      ".env.local",
    ]);
  });
});
