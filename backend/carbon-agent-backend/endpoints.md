# Frontend and backend endpoints

Next.js provides the user-facing application and proxies `/api/*` requests to
FastAPI. Supabase Auth manages passwords and sessions. Protected requests send
`Authorization: Bearer <access-token>`; FastAPI verifies the token with
Supabase Auth and derives the company ID and role from its server-side user
profile. The client cannot choose a company ID or role.

## Authentication and company administration

| Frontend request | FastAPI endpoint | Purpose | Access |
| --- | --- | --- | --- |
| `GET /api/health` | `GET /api/v1/health` | Verify FastAPI reachability | Public |
| `POST /api/auth/register/admin` | `POST /api/v1/auth/register/admin` | Create company, facilities, and admin profile | Valid Supabase identity |
| `POST /api/auth/register/employee` | `POST /api/v1/auth/register/employee` | Consume a valid invite and create an employee profile | Valid Supabase identity + invite |
| `GET /api/auth/me` | `GET /api/v1/auth/me` | Get the current user's company profile | Authenticated |
| `GET /api/auth/company` | `GET /api/v1/auth/company` | Read company and facilities | Company member |
| `PUT /api/auth/company` | `PUT /api/v1/auth/company` | Update company and facilities | Company admin |
| `GET /api/auth/employees` | `GET /api/v1/auth/employees` | List company members | Company admin |
| `PATCH /api/auth/employees/{user_id}` | Same | Activate/deactivate an employee | Company admin |
| `POST /api/auth/invitations` | Same | Generate an expiring, usage-limited invite | Company admin |
| `GET /api/auth/invitations` | Same | List invitation metadata (not codes) | Company admin |
| `DELETE /api/auth/invitations/{invitation_id}` | Same | Revoke an invitation | Company admin |
| `GET /api/logs` | `GET /api/v1/logs` | View company-tagged backend diagnostics | Company admin |

Supabase owns user credentials. Admin company registration happens after
Supabase identity creation so the API can atomically associate the verified
identity with the new company. Employee signup requires an invitation; the
server stores only a hash of each generated code and atomically enforces
expiration, revocation, and usage limits.

## Company-scoped ingestion and records

All routes below require a Supabase bearer token and derive tenant scope from
the authenticated profile. Company admins and employees can upload and view
their company's records and eligible normalized reports. Approval and
reprocessing are admin-only.

| Frontend request | FastAPI endpoint | Purpose |
| --- | --- | --- |
| `POST /api/ingestion/file` | `POST /api/v1/ingestion/file` | Upload and store one source file |
| `GET /api/reports/{upload_id}` | `GET /api/v1/reports/{upload_id}` | Retrieve the stored report |
| `GET /api/ingestion/result/{upload_id}` | `GET /api/v1/ingestion/result/{upload_id}` | Retrieve standardized ingestion output |
| `POST /api/v1/uploads` | `POST /v1/uploads` | Stage files for bounded background processing |
| `GET /api/v1/uploads/batches/{batch_id}` | `GET /v1/uploads/batches/{batch_id}` | Read batch and per-file status |
| `GET /api/v1/uploads/{file_id}` | `GET /v1/uploads/{file_id}` | Read one upload status |
| `POST /api/v1/uploads/{file_id}/retry` | `POST /v1/uploads/{file_id}/retry` | Retry a failed staged file |
| `POST /api/v1/documents` | `POST /v1/documents` | Create normalized document/job record |
| `GET /api/v1/jobs/{job_id}` | `GET /v1/jobs/{job_id}` | Read company-scoped job state |
| `GET /api/v1/documents/{document_id}` | Same | Read company-scoped document state |
| `GET /api/v1/documents/{document_id}/ingestion-result` | Same | Retrieve normalized result |
| `GET /api/v1/documents` | Same | Discover company documents |
| `POST /api/v1/documents/{document_id}/approve` | Same | Approve a run (admin only) |
| `POST /api/v1/documents/{document_id}/reprocess` | Same | Reprocess a document (admin only) |
| `GET /api/v1/documents/{document_id}/artifacts/{artifact_type}` | Same | Retrieve an authorized artifact |

Uploads accept Markdown and arbitrary non-video file types. Known document
formats retain MIME and signature validation; video extensions and `video/*`
MIME types are rejected before storage. Unknown non-video files are stored and
receive an explicit extraction result if no parser is available.

`frontend/next.config.ts` proxies frontend `/api/*` requests to FastAPI during
development. `/api/auth/*` maps to FastAPI `/api/v1/auth/*`; `/api/v1/*`
document and upload requests map to FastAPI `/v1/*`.

The multi-file upload flow sends `multipart/form-data` with repeated `files`
fields and an optional `X-Upload-Batch-ID`. FastAPI validates and stages each
file, then processes files independently using a bounded in-process executor.
The response is `202` with a `batch_id` and per-file IDs. The batch status
response includes `status` (`processing`, `completed`, or `failed`),
`total_files`, `completed_files`, `failed_files`, and per-file `progress`,
document/job IDs, and safe error messages. Successful staged files are deleted;
failed staged files remain available for retry until cleaned up.

The Next.js workspace uses `frontend/src/services/uploads.ts`: it sends
each selected or dropped file with `XMLHttpRequest` upload progress, polls the
batch until terminal, renders per-file status and errors, and calls the retry
endpoint for failed files. Upload validation errors return `400` (missing or
empty input); per-file size and staging failures are represented as failed
items in the `202` batch response. Status and retry errors return `403` (batch
ownership conflict), `404` (unknown or out-of-company item), `409` (batch
count or retry conflict), or `410` (staged content no longer available).
Protected routes return `401` for missing/invalid Supabase tokens and `403` for
an authenticated user without the required role.

Each upload's standardized result is stored in SQLite and as a JSON file under
`backend/storage/ingestion/json/<file_id>.json`. The ingestion result endpoint
checks tenant ownership before returning the stored JSON output. Tokenization
does not run during ingestion.

Feature 15 also exposes the normalized ingestion contract under `/v1`:

- `POST /v1/documents` creates an intentional document identity and job;
  `Idempotency-Key` makes retried requests return the original identity.
- `GET /v1/jobs/{job_id}` and `GET /v1/documents/{document_id}` return
  company-scoped lifecycle state.
- `GET /v1/documents/{document_id}/ingestion-result` exposes only RAG-eligible
  normalized results.
- `GET /v1/documents?rag_eligible=true&cursor=0&limit=50` discovers eligible
  documents with their current extraction run.
- `POST /v1/documents/{document_id}/approve` approves a specific extraction
  run; `POST /v1/documents/{document_id}/reprocess` creates a new run without
  changing the document identity.
- `GET /v1/documents/{document_id}/artifacts/{artifact_type}` serves
  authorized original, Markdown, HTML, or metadata artifacts.

The upload response also includes `file_id`, `company_id`, `filename`,
`file_type`, `status`, `processing_summary`, `outputs`, `validation`, and
`created_at`. JPG, JPEG, PNG, WEBP, GIF, HEIC, and HEIF uploads are stored
under the private `images/` directory. They are accepted without OCR and
return a validation warning until image text extraction is implemented.
