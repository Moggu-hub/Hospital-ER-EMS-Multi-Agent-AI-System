import { describe, expect, it } from "vitest";
import {
  decryptBuffer,
  decryptSecret,
  encryptBuffer,
  encryptSecret,
  maskSecret,
  sha256Hex,
  timingSafeEqualString,
} from "@/lib/security/crypto";

const KEY_HEX = "0123456789abcdef".repeat(4);
const OTHER_KEY_HEX = "fedcba9876543210".repeat(4);

describe("AES-256-GCM cryptography helpers", () => {
  it("encrypts and decrypts UTF-8 Thai and ASCII secrets round-trip", () => {
    const original = "line-secret-ทดสอบ-ศูนย์กู้ชีพ-12345";
    const encrypted = encryptSecret(original, KEY_HEX);

    expect(encrypted).not.toContain(original);
    expect(decryptSecret(encrypted, KEY_HEX)).toBe(original);
  });

  it("produces unique ciphertext for identical plaintexts using random IV", () => {
    const first = encryptSecret("same-channel-secret", KEY_HEX);
    const second = encryptSecret("same-channel-secret", KEY_HEX);

    expect(first).not.toBe(second);
    expect(decryptSecret(first, KEY_HEX)).toBe("same-channel-secret");
    expect(decryptSecret(second, KEY_HEX)).toBe("same-channel-secret");
  });

  it("rejects tampered ciphertext, tampered auth tag, wrong key, or malformed payload", () => {
    const encrypted = encryptSecret("sensitive-token-value", KEY_HEX);
    const parts = encrypted.split(":");
    expect(parts).toHaveLength(4);

    const tamperedBody = `${parts[0]}:${parts[1]}:${parts[2]}:ff${(parts[3] ?? "").slice(2)}`;
    const tamperedTag = `${parts[0]}:${parts[1]}:00${(parts[2] ?? "").slice(2)}:${parts[3]}`;

    expect(() => decryptSecret(tamperedBody, KEY_HEX)).toThrow();
    expect(() => decryptSecret(tamperedTag, KEY_HEX)).toThrow();
    expect(() => decryptSecret(encrypted, OTHER_KEY_HEX)).toThrow();
    expect(() => decryptSecret("invalid-format", KEY_HEX)).toThrow();
  });

  it("encrypts and decrypts binary buffers and rejects tampered buffers", () => {
    const raw = Buffer.from([1, 2, 3, 4, 250, 251, 252, 255]);
    const sealed = encryptBuffer(raw, KEY_HEX);

    expect(Buffer.compare(decryptBuffer(sealed, KEY_HEX), raw)).toBe(0);

    const tampered = Buffer.from(sealed);
    tampered[tampered.length - 1] = (tampered.at(-1) ?? 0) ^ 0xff;
    expect(() => decryptBuffer(tampered, KEY_HEX)).toThrow();
  });

  it("provides timing-safe string comparison, sha256Hex, and masking", () => {
    expect(timingSafeEqualString("abc123", "abc123")).toBe(true);
    expect(timingSafeEqualString("abc123", "abc124")).toBe(false);
    expect(timingSafeEqualString("abc", "abcd")).toBe(false);

    expect(sha256Hex("hello")).toHaveLength(64);
    expect(maskSecret("1234567890abcdef")).toBe("1234...cdef");
    expect(maskSecret("short")).toBe("****");
  });
});
