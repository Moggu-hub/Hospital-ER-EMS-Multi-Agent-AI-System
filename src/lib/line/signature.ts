// Copyright 2026 Pittayut Jansutjawan
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
// Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

import { createHmac } from "node:crypto";
import { timingSafeEqualString } from "@/lib/security/crypto";

export function verifyLineSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  channelKey: string,
): boolean {
  if (!signatureHeader || !channelKey) {
    return false;
  }
  const expectedDigest = createHmac("sha256", channelKey)
    .update(rawBody, "utf8")
    .digest("base64");
  return timingSafeEqualString(signatureHeader.trim(), expectedDigest);
}
