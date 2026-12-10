# Architecture Context

## Stack

| Layer | Technology | Role |
| --- | --- | --- |
| Backend Framework | FastAPI | API, ingestion pipeline, and observability |
| Frontend | Next.js | User-facing dashboard and upload experience |
| Auth | Supabase Auth | User sign-in and identity verification |
| Tenant scope | Company profile associated with each Supabase user | Company-isolated records and role-based operations |
| Database | SQLite in development, PostgreSQL planned | Upload metadata, structured records, extracted text, and ingestion reports |
| Object Storage | Private local storage in development | Original uploads and standardized result JSON files |
| Observability | Structured JSON logs + OpenTelemetry-compatible tracing | Diagnostics and request correlation |

## System Boundaries

- `backend/` contains the FastAPI application, authentication dependency,
  ingestion pipeline, dataset/document loaders, preprocessing, retrieval
  utilities, evaluation metrics, validation, storage, migrations, and tests.
- `frontend/` contains the Next.js user interface.
- Future RAG and agent services remain separate from the FastAPI API.

## Auth and Access Model

- Supabase Auth owns passwords and sessions. The browser sends the access token
  to FastAPI; FastAPI verifies it with Supabase Auth's `/auth/v1/user` endpoint.
- `company_users` associates each Supabase user ID with exactly one company,
  full name, email, and `admin` or `employee` role. The API derives company and
  role exclusively from this stored profile, never from request parameters or
  client metadata.
- A new admin registers a company and becomes its admin in one database
  transaction. Employee profiles are created only after a valid, unexpired,
  non-revoked invitation has remaining uses; invitation codes are stored as
  SHA-256 hashes and usage is consumed atomically with registration.
- Admins manage company details/facilities, invitations, and employee access.
  Employees can use company-scoped workspace and ingestion APIs but cannot
  manage members, invitations, company details, or approve/reprocess records.
- Company records and all existing upload/document APIs are scoped by the
  authenticated user's company ID. Inactive employee profiles are rejected.

## Invariants

1. Request handlers do not run long-lived background work.
2. Original uploaded files are stored privately using opaque UUID filenames;
   image uploads use the private `storage/ingestion/images/` directory and
   support JPG, JPEG, PNG, WEBP, GIF, HEIC, and HEIF.
3. Upload metadata is company-scoped and duplicate detection is
   company/checksum scoped. The fixed local company identity is not used.
4. Structured logs and traces do not contain bearer tokens or file contents.
5. Structured ingestion records, extracted text, and reports are private and
   scoped to the authenticated tenant. Tokenization is not part of ingestion.
6. Standardized ingestion reports are retrieved through an authenticated,
   tenant-scoped API endpoint; filesystem paths are never accepted from the client.
7. Ingestion result JSON files are stored under the private
   `storage/ingestion/json/` directory and accessed by upload ID after tenant
   ownership is verified.
8. Ingestion responses expose only the standardized processing summary, output
   identifiers, validation issues, and UTC creation timestamp.
9. The backend targets Python 3.15+ and uses native PEP 810 `lazy from`
   imports for ingestion and retrieval utilities; those modules load at first
   use.
10. When `OCR_SERVICE_URL` is configured, PDF and image uploads are sent to
    the Chandra/vLLM adapter with bounded timeout and retries. Its Markdown,
    HTML, and metadata artifacts are stored privately under
    `storage/ingestion/artifacts/<upload_id>/`; OCR failures are explicit
    failed ingestion results.
11. Feature 15 document/job APIs are exposed under `/v1`. Development uses
    SQLite-compatible logical records for documents, jobs, extraction runs,
    artifacts, and approvals; production PostgreSQL migration must retain
    those logical boundaries and run history.
12. Upload validation is denylist-based for videos: known formats remain
    signature/MIME validated, while arbitrary non-video files are accepted for
    private storage and explicit parser-result reporting.
13. Except for health checks, company and ingestion APIs require a valid
    Supabase bearer token. Company IDs and roles always come from the verified
    server-side user profile.
14. Invitation codes are random, hashed at rest, expiring, usage-limited, and
    revocable. A valid invitation is consumed atomically when an employee
    profile is inserted.
