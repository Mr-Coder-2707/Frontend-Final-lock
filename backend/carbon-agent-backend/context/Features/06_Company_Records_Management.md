Read 'AGANTS.md' before stating


Build the **Company Records Management** module backend.

### Requirements
- Create a unique **record ID** for every record.
- Associate each record with a **company ID** and optional **facility ID**.
- Store:
  - File/data source name
  - Record category (electricity, fuel, production, waste, etc.)
  - Reporting period
  - Upload date
  - Processing status
- Enforce **authentication, permissions, and company-level isolation**.
- Add validation, structured logging, and tests.

### API Endpoints
- `GET /api/records` — list records
- `GET /api/records/{id}` — view a record
- `PATCH /api/records/{id}` — update record metadata
- `GET /api/records/{id}/download` — download the file
- `DELETE /api/records/{id}` — delete a record

Users must only access records they are authorized to access.


- create structurd logs and tracing
- make a requirements.txt file for the requirements you will add
- Do not bypass architecture without clear technical reason.
- Update the test folder with test functions for every new feature

Keep the module modular and ready for future **processing, AI/RAG, and carbon calculation pipelines**.

### check when done 
- All the modules work proprly
- no errors