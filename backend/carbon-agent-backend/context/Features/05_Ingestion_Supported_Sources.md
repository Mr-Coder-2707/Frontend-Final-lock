Read 'AGANTS.md' before stating

Build the **Ingestion Module** backend.

### Requirements
- Support file uploads: **PDF, DOCX, XLSX, CSV, JPG, JPEG, PNG, WEBP**.
- Create:
  - `POST /api/ingestion/file` — single file
  - `POST /api/ingestion/files` — multiple files
- Validate **file type, MIME type, and file size**.
- Associate uploads with the **authenticated company** and enforce tenant isolation.
- Store files securely outside the source code.
- Generate safe unique storage names.
- Calculate **SHA-256 hash** and detect duplicates per company.
- Create an `Ingestion` database record with:
  `id, company_id, filename, mime_type, file_size, hash, storage_path, status, timestamps`.
- Use statuses: `PENDING, STORED, PROCESSING, COMPLETED, FAILED, DUPLICATE`.
- Return clean, structured API responses.
- Supabase Auth verifies callers; ingestion is scoped to the authenticated
  user's company profile (see Feature 18).
- add a simple front end using next to show the feature 
- Use a **storage abstraction** so S3/object storage can be added later.
- Keep the architecture modular and ready for future database ingestion.

- create structurd logs and tracing
- make a requirements.txt file for the requirements you will add
- Do not bypass architecture without clear technical reason.
- Update the test folder with test functions for every new feature

### Scope
**Only implement ingestion.**  
Do not implement OCR, document parsing, AI/RAG, agents, or carbon calculations.

Flow:

`Upload → Validate → Company → Hash → Duplicate Check → Store → Record → Response`

### check when done 
- All the modules work proprly
- no errors