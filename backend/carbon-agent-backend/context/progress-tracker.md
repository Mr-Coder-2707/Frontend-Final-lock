# Progress Tracker

Update this file after every meaningful implementation change.

## Current Phase

- Supabase authentication and company RBAC integrated and verified

## Current Goal

- Prepare production database/worker deployment while maintaining company
  isolation and the Feature 15 ingestion v1 lifecycle contract.

## Completed
- Replaced Vite/React with Next.js and removed the initial Clerk integration;
  the application temporarily used a public local company scope before Feature
  18 added Supabase authentication and company RBAC below.

- Added the 11_pipeline dataset and document loaders for TXT, PDF, DOCX, CSV,
  JSON, XLSX, and TREC-style sources.
- Added reusable tokenization, stopword removal, stemming, inverted indexing,
  query processing, ranking, and retrieval evaluation metrics.
- Added regression coverage for loaders, preprocessing, indexing, and
  evaluation.
- Added authenticated report retrieval for stored ingestion results.
- Added FastAPI application entry point and health endpoint.
- Added Clerk RS256 bearer-token verification using issuer/JWKS configuration
  derived from the existing Clerk publishable key when needed.
- Added company-scoped file upload validation, SHA-256 duplicate detection,
  private local storage, and SQLite metadata migration.
- Added structured JSON request logging and OpenTelemetry-compatible tracing.
- Added Next.js Clerk session verification and upload UI routed to FastAPI.
- Added a Clerk organization switcher and active-organization session status
  so uploads receive the required organization claim.
- Added Clerk-documented organization list and organization creation routes,
  with upload/session checks gated on the active organization.
- Added the required Clerk `choose-organization` session-task route and
  explicit organization-aware, uncached token requests for API calls.
- Removed organization membership as an upload prerequisite; uploads now use
  the verified organization claim when present and the Clerk subject as a safe
  user-scoped fallback.
- Replaced the frontend Clerk environment configuration with the new Clerk
  instance credentials; the root local environment already contains the same
  credentials for FastAPI issuer discovery.
- Replaced Django dependencies, routes, settings, and runtime files.
- Added the 13_adjusting_output structured ingestion response, image format
  support, image storage isolation, and ingestion tracing/log events.
- Removed token artifact generation from the upload path and replaced token
  reports with persisted standardized ingestion results.
- Added standardized Feature 14 upload/report responses, deterministic text
  extraction persistence, and DOCX/PDF table extraction alongside CSV/XLSX
  rows.
- Updated the frontend result panel to display the Feature 14 response.
- Added private JSON result files under `storage/ingestion/json/` and an
  authenticated tenant-scoped ingestion result endpoint.
- Switched ingestion and retrieval utility imports to Python 3.15 native PEP
  810 `lazy from` syntax and removed backend `__future__` imports.
- Changed ingestion to store every extracted record and report zero rejected
  records. Image uploads skip content extraction and return the JSON response
  template after storing the original file.
- Persisted extracted rows under the upload's database record and refresh the
  row count and stored records when a duplicate upload is received.
- Installed the declared PDF table parser in the active Python environment and
  kept readable-PDF text ingestion available when that optional parser is absent.
- Hardened CSV/XLSX/DOCX/PDF extraction for blank or duplicate headers and
  uneven row widths, and added JSON object/array record extraction.
- Added explicit empty-file, oversized-file, MIME mismatch, Windows filename,
  and missing-PDF-parser regression coverage.
- Added configurable Chandra/vLLM OCR integration for PDF and image uploads,
  bounded timeout/retries, private Markdown/HTML/metadata artifact storage,
  and explicit failed status on OCR errors.
- Raised the default upload limit to the guide's 50 MB requirement.
- Kept OCR and document extraction outside SQLite transactions so persistence
  transactions remain short and atomic.
- Added mocked OCR success/failure regression tests; all 34 backend tests pass.
- Added additive Feature 15 `/v1` document and job APIs with company scoping,
  50 MB/MIME/signature validation, idempotency keys, normalized schema v1
  results, source references, artifact IDs, run history, approval records,
  reprocessing, and RAG eligibility blocking.
- Added Feature 15 regression coverage for idempotent creation, normalized
  content units/artifacts, and blocked failed results.
- Added lifecycle schema initialization during backend migration and documented
  the new `/v1` contract endpoints.
- Wired the frontend upload flow to `/v1/documents` and normalized
  `/ingestion-result` responses, preserved OCR HTML/metadata artifacts by
  artifact type, added reviewer-role authorization, and preserved XLSX
  formulas with cached values.
- Added OCR artifact retrieval coverage; backend tests and frontend production
  build are passing after the final query fix.
- Fixed the frontend `/api/v1/*` rewrite so new Feature 15 document uploads
  reach FastAPI `/v1/*` instead of the invalid `/api/v1/v1/*` path.
- Centralized browser requests through `NEXT_PUBLIC_CARBONA_API_BASE_URL`,
  defaulting to the same-origin `/api` proxy, while retaining
  `FASTAPI_BACKEND_URL` as the internal Next.js-to-FastAPI destination.
- Audited the source tree for exact duplicates and removed the unused empty
  `backend/reject.py` placeholder; generated pytest cache duplicates were left
  out of source cleanup.
- Consolidated local configuration to `frontend/.env.local` and one root
  `.env.example`; backend settings now load the shared frontend environment.
- Consolidated ignore rules into the root `.gitignore` and removed the
  redundant frontend `.gitignore` and `.envignore` files.

## In Progress

- Validate API-level approval, reprocessing, and PostgreSQL deployment behavior
  for Feature 15.

## Next Up

- Add PostgreSQL repository/schema deployment and worker-backed asynchronous
  processing before production rollout.

## Open Questions

- Which production object storage and database deployment will replace local
  development storage?
- Which downstream tokenizer, ranker, and evaluation package implementations
  will be selected?

## Architecture Decisions

- FastAPI is the authoritative API. Supabase Auth verifies identities; server
  profiles determine the company and `admin`/`employee` role.
- Each ingestion record uses the authenticated user's company ID. The fixed
  `local` company identity is no longer used for API requests.
- Upload metadata is stored in SQLite for development and migrated through the
  SQL migration under `backend/migrations/versions/`.
- Original files are stored outside source code and are addressed by opaque
  UUID-based filenames.
- Structured logs and trace spans never include bearer tokens or file content.
- Structured records, extracted text, and standardized ingestion reports are
  persisted privately in the tenant-scoped ingestion pipeline. The standardized
  result is also stored as JSON beneath `storage/ingestion/json/`. Tokenization
  and record rejection do not run during file ingestion. Configured Chandra
  OCR stores Markdown, HTML, and metadata artifacts privately for PDFs/images.
- Feature 15 normalized results use schema version `1.0`; document IDs remain
  stable across reprocessing, while each extraction run receives a new ID.
- The two Feature 14 and Feature 15 contract documents remain unchanged and
  are the authoritative ingestion/OCR specifications.
- Feature 17 processing uses a bounded `ThreadPoolExecutor` and SQLite with
  the existing `register_document` contract as the single ingestion
  implementation.
- Broadened upload registration to accept arbitrary non-video files, including
  Markdown and unknown MIME types, while rejecting video extensions/MIME types.
  Known formats retain signature and MIME validation; unsupported non-video
  content is stored and receives an explicit extraction failure result.
- Updated the upload UI, endpoint documentation, and architecture invariant to
  describe the non-video denylist behavior; all 41 backend tests and the
  frontend build pass.
- Replaced the Next.js frontend with a Vite React application using
  `@clerk/react`, configured the requested `VITE_CLERK_PUBLISHABLE_KEY`, and
  removed the Next.js app/configuration files.
- Updated backend Clerk key discovery to read the Vite environment variable
  from the shared frontend environment before the legacy Next.js variable.
- Added organization-first Clerk UI with organization switching and creation;
  document uploads are disabled until an active organization is selected and
  API requests continue to use uncached Clerk bearer tokens.
- Added Vite development proxying for `/api`, refreshed frontend ignore rules,
  added a Vite test folder for API helper/error behavior, and verified the
  frontend production build.
- Added the Feature 17 multi-file upload workflow with tenant-scoped SQLite
  batch/item state, bounded in-process background processing, independent
  per-file failures, staged-file cleanup, retries, batch/file status
  endpoints, structured logs, and tracing.
- Updated the Vite frontend for multi-file selection, XHR upload progress,
  batch polling, per-file status/error display, and failed-file retries.
- Added Feature 17 endpoint documentation and verified the backend test suite,
  frontend tests, and production build.
- Fixed native worker processing for staged known formats by preserving the
  MIME type when reconstructing `UploadFile` instances.

## RBAC Unit Update

- Added Clerk RBAC claim normalization for `superadmin`, `org:admin`, and
  `org:member`, including public-metadata superadmin detection and active
  organization role extraction.
- Added reusable React Router protected routes, role-aware navigation,
  organization switching, organization administration UI, and superadmin UI.
- Added role-scoped upload/document queries, superadmin cross-organization
  visibility, admin membership endpoints, and superadmin Clerk organization,
  user, and organization lifecycle endpoints.
- Added the Clerk Python Backend SDK seed script and documented dashboard
  setup, session claims, environment variables, and local RBAC verification in
  `README.md`.
- Verified the RBAC unit with all 42 backend tests and the frontend production
  build passing.
- Created two development Clerk superadmin accounts and documented their
  credentials and first-login instructions in `README.md`.
- Hardened superadmin provisioning so the role is code-controlled, exactly two
  accounts are managed, credentials are read from server-only environment
  variables, updates revoke other sessions, and plaintext credentials are no
  longer stored in `README.md`.
- Installed the declared Clerk Backend SDK in the project virtual environment,
  added an actionable missing-SDK error, and corrected the README commands to
  run provisioning with `.venv`'s Python interpreter.
- Added automatic `.venv` re-execution for VS Code/system-Python launches and
  corrected Clerk email rotation to use the SDK's dedicated email replacement
  operation.
- Added Supabase Auth token verification and SQLite company, facility, user,
  and invitation tables with atomic admin/employee registration.
- Replaced the fixed local company scope with authenticated tenant resolution
  across ingestion, uploads, reports, documents, artifacts, and jobs; limited
  company administration, invitations, approvals, and reprocessing to admins.
- Added admin/employee sign-in and onboarding, company/facility management,
  employee activation controls, invitation generation/revocation, and
  bearer-token uploads plus company-scoped document/report browsing to the
  Next.js dashboard.
- Added structured auth events, tenant/role trace attributes, environment
  examples, API documentation, architecture/standards updates, and focused
  auth/RBAC tests. All 44 backend tests and the frontend production build pass.
