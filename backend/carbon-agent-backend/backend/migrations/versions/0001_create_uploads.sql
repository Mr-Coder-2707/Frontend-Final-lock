CREATE TABLE IF NOT EXISTS uploads (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_hash TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(company_id, file_hash)
);

CREATE TABLE IF NOT EXISTS ingestion_reports (
    upload_id TEXT PRIMARY KEY REFERENCES uploads(id),
    company_id TEXT NOT NULL,
    report_json TEXT NOT NULL,
    extracted_text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
