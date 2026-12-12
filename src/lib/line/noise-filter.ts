// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

const NOISE_PHRASES = new Set([
  "ok",
  "okay",
  "k",
  "thanks",
  "thank you",
  "ty",
  "รับทราบ",
  "รับทราบครับ",
  "รับทราบค่ะ",
  "รับทราบคะ",
  "ทราบ",
  "ทราบครับ",
  "ทราบค่ะ",
  "ขอบคุณ",
  "ขอบคุณครับ",
  "ขอบคุณค่ะ",
  "ขอบคุณมาก",
  "ขอบคุณมากครับ",
  "ขอบคุณมากค่ะ",
  "ขอบพระคุณ",
  "ขอบพระคุณครับ",
  "ขอบพระคุณค่ะ",
  "ครับ",
  "ค่ะ",
  "คะ",
  "จ้า",
  "จ้ะ",
  "ได้เลย",
  "ได้เลยครับ",
  "ได้เลยค่ะ",
  "เยี่ยม",
  "สาธุ",
]);

function normalizeLineText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[!?.~ๆ]+$/g, "")
    .replace(/\s+/g, " ");
}

export function isNoiseLineMessage(
  messageType: string,
  text?: string | null,
): boolean {
  if (messageType === "sticker") {
    return true;
  }
  if (messageType !== "text") {
    return false;
  }
  const normalized = normalizeLineText(text ?? "");
  if (!normalized) {
    return true;
  }
  return NOISE_PHRASES.has(normalized);
}
