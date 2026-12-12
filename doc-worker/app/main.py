# Copyright 2026 Pittayut Jansutjawan
# SPDX-License-Identifier: Apache-2.0
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
# Provided on an "AS IS" basis without warranties; see LICENSE and DISCLAIMER.md.

from fastapi import FastAPI
from pydantic import BaseModel


# Stateless boundary enforced by PDPA Section 26: doc-worker must never connect to PostgreSQL.
class HealthResponse(BaseModel):
    status: str
    service: str
    mode: str


app = FastAPI(
    title="ER/EMS Doc Worker",
    description="Stateless document extraction, local Thai OCR/PHI redaction, and Thai docx service.",
    version="0.1.0",
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", service="doc-worker", mode="stateless")
