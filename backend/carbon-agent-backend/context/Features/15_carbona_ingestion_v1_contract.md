Read 'AGANTS.md' before stating

### task and role 
you are a senior backend developer that knows all the fundematals of programming and all the advace things 

# CARBONA — Ingestion v1 Backend Implementation Contract
*File ingestion, extraction, normalization, PostgreSQL storage, and RAG handoff*

**Purpose:** Define what the backend team must build beyond OCR: the full ingestion lifecycle and the JSON contract returned to Carbona and consumed by RAG.

---

## 1. End-to-End Flow

| 1. Upload & Validate | 2. Extract | 3. Normalize | 4. Store & Expose |
| :--- | :--- | :--- | :--- |
| Authenticate; enforce 50 MB; validate signature and company access; create `document_id` + `job_id`. | PDF/images: Chandra via vLLM.<br>DOCX: native parser first, fallback if feasible.<br>CSV/XLSX: native parsers. | Build stable JSON; preserve tables, raw values, metadata provenance, source locations, warnings, and errors. | Persist originals and artifacts in PostgreSQL. RAG pulls only eligible normalized results through API. |

---

## 2. Agreed v1 Decisions

| Area | Decision |
| :--- | :--- |
| **Accepted formats** | PDF, PNG/JPG, DOCX, CSV, XLSX |
| **Upload limit** | 50 MB per original file |
| **OCR** | Chandra self-hosted through vLLM |
| **Artifacts** | Original file + Markdown + HTML + normalized metadata JSON |
| **Storage** | PostgreSQL stores original files, artifacts, normalized content, and run history |
| **Partial extraction** | Keep successful content; flag failed pages/sections |
| **RAG handoff** | RAG pulls from ingestion API; ingestion does not call RAG directly |
| **Eligibility** | `completed` eligible; `completed_with_warnings` eligible only after validation; `needs_review` blocked pending approval; `failed` blocked |
| **Duplicates** | Each intentional upload gets a new `document_id`; checksum detects identical content, idempotency key prevents retry duplicates |
| **XLSX formulas** | Preserve formula and cached value separately; flag missing/potentially stale cache; never recalculate |
| **Failed-run retention** | Retain until manually deleted; deletion is authorized and audited |

---

## 3. API Contract

All endpoints require authentication and company-level authorization. Exact authentication mechanism is deployment-specific.

| Endpoint | Purpose / Behavior |
| :--- | :--- |
| `POST /v1/documents` | Upload/register file. Validate size, signature, MIME, authorization. Return `document_id`, `job_id`, and initial job status. Reject >50 MB before creating a job. |
| `GET /v1/jobs/{job_id}` | Return job status, timestamps, safe error codes, retry/attempt info. Do not expose stack traces or internal paths. |
| `GET /v1/documents/{document_id}` | Return current document status, metadata, latest run ID, and eligibility summary. |
| `GET /v1/documents/{document_id}/ingestion-result` | Return normalized JSON only when current extraction is RAG-eligible. Block `needs_review`, `failed`, and processing results. |
| `GET /v1/documents?rag_eligible=true&cursor=...&limit=...` | Paginated discovery of eligible/updated documents for RAG. Include current `extraction_run_id` so RAG can detect changed versions. |
| `POST /v1/documents/{document_id}/approve` | Authorized reviewer approves a specific `extraction_run_id`. Record reviewer, time, decision, and reason. Approval never automatically transfers to a new run. |
| `POST /v1/documents/{document_id}/reprocess` | Create a new extraction run while preserving historical runs and artifacts. Do not duplicate document identity. |
| `GET /v1/documents/{document_id}/artifacts/{artifact_type}` | Return authorized artifact download/stream. Artifact ID itself is not authorization. |

---

## 4. Processing and Status Rules

### Job Status
| Job Status | Meaning |
| :--- | :--- |
| `queued` / `processing` / `completed` / `failed` | State of the asynchronous processing job. A completed job can still produce a document that needs review or has warnings. |

### Document Status
| Document Status | Meaning / RAG Behavior |
| :--- | :--- |
| `completed` | Extraction and validation succeeded; eligible for RAG. |
| `completed_with_warnings` | Some content missing or uncertain; eligible only if remaining content passes validation and gaps are explicit. |
| `needs_review` | Blocked until authorized approval of the exact extraction run. |
| `failed` | No usable result; blocked from RAG. |

> **Note:** Never hold a PostgreSQL transaction open while OCR runs. Process outside the transaction, then save artifacts/results in short transactions.

---

## 5. Normalized Output JSON

This is the proposed stable envelope. Values are illustrative. Optional values should be `null` or omitted consistently; never invent missing data.

```json
{
  "schema_version": "1.0",
  "document_id": "doc-123",
  "company_id": "company-123",
  "filename": "electricity_report.pdf",
  "file_type": "application/pdf",
  "document_status": "completed_with_warnings",
  "rag_eligibility": {
    "eligible": true,
    "reason_code": "VALID_PARTIAL_EXTRACTION"
  },
  "extraction": {
    "extraction_run_id": "run-001",
    "method": "chandra_vllm",
    "extractor_version": "pinned-version",
    "partial": true
  },
  "metadata": {
    "reporting_period_start": "2026-01-01",
    "reporting_period_end": "2026-12-31",
    "document_type": "electricity_report",
    "language": "en",
    "file_size_bytes": 245760,
    "sha256": "example-checksum"
  },
  "content_units": [
    {
      "unit_id": "unit-001",
      "unit_type": "text",
      "content": "Electricity consumption for January was 1200 kWh.",
      "source_references": [
        {
          "page": 1
        }
      ]
    }
  ],
  "artifacts": {
    "original_file": { "artifact_id": "artifact-001" },
    "markdown": { "artifact_id": "artifact-002" },
    "html": { "artifact_id": "artifact-003" },
    "metadata_json": { "artifact_id": "artifact-004" }
  },
  "warnings": [
    {
      "code": "PARTIAL_EXTRACTION",
      "severity": "warning",
      "message": "Page 20 could not be extracted.",
      "source_reference": { "page": 20 }
    }
  ],
  "errors": []
}
```

---

## 6. What Each JSON Field Means

| Field | Meaning / Rule |
| :--- | :--- |
| `schema_version` | Version of Carbona's response schema, independent of parser/model version. |
| `document_id` | Stable ID for this intentional upload. A matching checksum does not merge identities. |
| `company_id` | Owner company. Derive/verify from authenticated permissions; never trust unverified client input. |
| `filename` / `file_type` | Original display filename and verified MIME type. Do not use filename as a filesystem path or trust extension alone. |
| `document_status` | Overall extraction/review state; not the same as `job_status`. |
| `rag_eligibility` | Backend-computed gate. `eligible` is boolean; `reason_code` is stable machine-readable explanation. |
| `extraction` | Run ID, method, version, and partial flag. Use run ID to tie content, artifacts, and approvals to one exact extraction. |
| `metadata` | Reporting period, document type, language, file size, checksum. Unknown values are `null`/omitted, not guessed; record provenance for inferred fields. |
| `content_units` | Extracted text/table/spreadsheet units, ordered and traceable to original source locations. |
| `artifacts` | IDs for original file, Markdown, HTML, and normalized metadata JSON stored in PostgreSQL; IDs do not bypass authorization. |
| `warnings` / `errors` | Structured findings with stable code, severity, message, and source location when known. Do not expose stack traces. |

---

## 7. Content-Unit and Provenance Rules

Content units are the main extracted material made available to RAG. Do not flatten structured data if it loses meaning.

| Input Type | Minimum Source Reference | Preservation Requirements |
| :--- | :--- | :--- |
| **PDF** | Page number; bounding box if provided | Page order, text/table structure, failed pages explicitly flagged. |
| **PNG/JPG** | Image ID; OCR box if provided | Retain image-level provenance and layout when available. |
| **DOCX** | Paragraph/table/row/cell where available | Headings, paragraphs, tables, reading order, native parser first. |
| **CSV** | Row + column/header | Preserve headers, order, encoding/delimiter decisions, and raw values. |
| **XLSX** | Sheet + cell/range | Preserve sheets, cell coordinates, formulas and cached values separately. Never recalculate formulas. |

---

## 8. Warnings and Errors

| Code | Use |
| :--- | :--- |
| `FILE_TOO_LARGE` | Upload exceeds 50 MB; reject before creating a job. |
| `INVALID_FILE_SIGNATURE` | File content does not match claimed type; reject/fail securely. |
| `UNSUPPORTED_FILE_TYPE` | Format not supported. |
| `FILE_CORRUPT` | Parser cannot read file. |
| `PARTIAL_EXTRACTION` | Some pages/sections/rows could not be extracted; preserve successful content. |
| `LOW_OCR_CONFIDENCE` | Only use if the extractor provides a quality signal; do not invent numeric confidence. |
| `MISSING_METADATA` | Expected metadata absent; severity depends on whether it is required. |
| `FORMULA_CACHED_VALUE_MISSING` | XLSX formula has no usable cached value; preserve formula and flag value as missing. |
| `EXTRACTION_FAILED` | No usable result after permitted attempts/fallbacks. |

---

## 9. PostgreSQL Storage Model

* Use separate logical records for `documents`, `ingestion_runs`, `document_artifacts`, `content_units`, and `review_decisions`.
* Store file bytes using `BYTEA` or a suitable large-object strategy.
* Use `JSONB` for flexible metadata/warnings/source references, with typed columns for ownership/status/filter fields.
* Keep old runs; failed-run artifacts remain until manually deleted.
* Never hold a transaction open during OCR.

---

## 10. Reliability, Security, and Retries

* **Idempotency:** Use an `Idempotency-Key` so a retried upload request does not create another document. A separate intentional upload always creates a new `document_id`, even if SHA-256 matches.
* **Reprocessing:** Reprocessing creates a new `extraction_run_id`. Keep historical runs and artifacts. A failed new run must not silently erase the last eligible run.
* **Approvals:** Approvals bind to a specific `extraction_run_id` and record reviewer, timestamp, decision, and reason. New runs require their own eligibility evaluation.
* **Transactions & Retries:** Run OCR outside database transactions. Use bounded retries for transient service failures; do not endlessly retry corrupt/unsupported files.
* **Security & Authorization:** Enforce company-level authorization on every document and artifact retrieval. Artifact IDs are not credentials. Protect service credentials; do not expose stack traces, internal paths, or sensitive document content in client-facing errors/logs.
* **Retention:** Retain failed-run artifacts until manually deleted. Deletion requires authorization and audit logging.

---

## 11. Definition of Done

- [ ] PDF, PNG/JPG, DOCX, CSV, and XLSX extraction tests pass.
- [ ] 50 MB limit and signature/MIME checks are enforced.
- [ ] PDF/image Chandra vLLM integration works; native parsers cover DOCX/CSV/XLSX, with DOCX fallback tested where feasible.
- [ ] Partial extraction preserves good content and marks failed source locations.
- [ ] Normalized JSON validates against the agreed schema and every content unit has source references when available.
- [ ] Original, Markdown, HTML, metadata JSON, and normalized content are stored in PostgreSQL and tied to a run.
- [ ] RAG can pull eligible results and cannot pull failed, processing, or unapproved `needs_review` documents.
- [ ] Arabic/mixed-language files, corrupt files, timeouts, retries, duplicate upload retries, and reprocessing are tested.
- [ ] XLSX formula/cached-value behavior is tested; no formula recalculation occurs.
- [ ] Backup/restore and database growth are tested with realistic file sizes.

---

## 12. OCR Setup References

* **Chandra Repository:** [github.com/datalab-to/chandra](https://github.com/datalab-to/chandra)
* **Model:** `datalab-to/chandra-ocr-2`

Before production, verify current install instructions, GPU/runtime compatibility, model revision, and model-weight license terms for Carbona's intended commercial self-hosted use. Exact dependency versions, endpoint authentication, upload timeout, worker concurrency, and page-count limits must be selected and tested by the implementation team.


### check when done 
- All the modules work proprly
- no errors