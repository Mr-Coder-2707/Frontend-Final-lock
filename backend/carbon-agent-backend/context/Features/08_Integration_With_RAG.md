Read 'AGANTS.md' before stating

## RAG Integration — Essential Prompt

Build the **RAG Integration** layer for my Carbo Guard backend.
make it in a separted file 

### 1. Requirements
- Send uploaded files and synchronized database records to the RAG/data-processing module.
- Track job status: `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`.
- Support asynchronous processing, configurable retries, and structured logging.
- Associate jobs with company and record IDs.
- Prevent duplicate processing.
- Enforce authentication, authorization, and company-level isolation.

### 2. API Endpoints

- `POST /api/processing/files` — Submit uploaded files using `multipart/form-data` (`files`, optional `record_id`, `category`, `reporting_period`).
- `POST /api/processing/records` — Submit an existing record or database source.
- `GET /api/processing/{job_id}` — Retrieve job status, attempts, timestamps, and errors.
- `POST /api/processing/{job_id}/retry` — Retry a failed job.

-Users must only access records they are authorized to access.
- create structurd logs and tracing
- make a requirements.txt file for the requirements you will add
- Do not bypass architecture without clear technical reason.
- Update the test folder with test functions for every new feature

Database record request example:

```json
{
  "record_id": "uuid",
  "source_type": "database",
  "connection_id": "uuid",
  "source_name": "electricity_usage",
  "category": "electricity",
  "reporting_period": "2026-01"
}
```

### 3. Payload Validation
- Validate UUIDs, required fields, data types, categories, and `YYYY-MM` reporting periods.
- Accept only `file` or `database` as `source_type`.
- Require `connection_id` and `source_name` for database sources.
- Validate file extensions, actual MIME types, file sizes, and maximum file count.
- Reject nonexistent or unauthorized records and cross-company access.
- Derive company identity from the authenticated session, never from client input.
- Prevent duplicate jobs using idempotency or deduplication.

### 4. Standard Error Response Schema

All errors must use a consistent JSON format:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      {
        "field": "reporting_period",
        "code": "INVALID_FORMAT",
        "message": "Expected YYYY-MM format."
      }
    ],
    "request_id": "uuid",
    "timestamp": "ISO-8601 datetime"
  }
}
```

### 5. Error Status Codes and Examples

Implement these responses consistently:

- **400 — Bad Request:** malformed JSON, missing fields, or invalid request structure.
- **401 — Unauthorized:** authentication is missing or invalid.
- **403 — Forbidden:** user lacks permission to perform the operation.
- **404 — Not Found:** record, connection, or job does not exist or is not accessible.
- **413 — Payload Too Large:** file or request exceeds configured limits.
- **415 — Unsupported Media Type:** unsupported file format or request content type.
- **422 — Validation Error:** invalid UUID, category, reporting period, or field value.
- **409 — Conflict:** duplicate submission or job cannot be retried in its current state.
- **429 — Too Many Requests:** rate limit exceeded.
- **500 — Internal Server Error:** unexpected server failure.
- **502 — Bad Gateway:** downstream RAG service returned an invalid response.
- **503 — Service Unavailable:** RAG service or processing queue is unavailable.
- **504 — Gateway Timeout:** downstream processing request timed out.

Each error must include a stable error code, safe human-readable message, request ID, and timestamp. Include field-level details when relevant.

### 6. Processing Errors
Job status responses must expose safe processing information:

```json
{
  "success": true,
  "data": {
    "job_id": "uuid",
    "record_id": "uuid",
    "status": "FAILED",
    "attempts": 3,
    "error": {
      "code": "RAG_PROCESSING_FAILED",
      "message": "Processing failed after the allowed retries.",
      "retryable": false
    },
    "created_at": "ISO-8601 datetime",
    "updated_at": "ISO-8601 datetime"
  }
}
```

Distinguish retryable errors from permanent errors. Do not expose stack traces, internal paths, database credentials, raw file contents, or sensitive downstream responses.

### 7. Responsibilities
**Backend:** Uploading, secure storage, database connections, record management, validation, job tracking, retries, and dispatching.

**RAG module:** Extraction, cleaning, chunking, embeddings, indexing, and retrieval.

### 8. Expected Deliverable
Implement documented endpoints, strict payload validation, standardized errors, asynchronous processing, configurable retries, structured logs, and automated tests. Keep the integration secure, modular, and ready for future AI agents and carbon-footprint calculations.



### check when done 
- All the modules work proprly
- no errors