import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse

import pipeline

SCHEMA_VERSION = "1.0"
EXTRACTOR_VERSION = "local-v1"
ACCEPTED_TYPES = {
    ".md": "text/markdown",
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".csv": "text/csv",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
ARTIFACT_TYPES = {"original_file", "markdown", "html", "metadata_json"}
VIDEO_EXTENSIONS = {
    ".3g2", ".3gp", ".avi", ".flv", ".m2ts", ".m4v", ".mkv", ".mov",
    ".mp4", ".mpeg", ".mpg", ".mts", ".ogv", ".ts", ".vob", ".webm", ".wmv",
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(pipeline.DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    ensure_schema(connection)
    return connection


def ensure_schema(connection: sqlite3.Connection) -> None:
    connection.executescript(
        """
        CREATE TABLE IF NOT EXISTS contract_documents (
            document_id TEXT PRIMARY KEY,
            company_id TEXT NOT NULL,
            filename TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            sha256 TEXT NOT NULL,
            storage_path TEXT NOT NULL,
            status TEXT NOT NULL,
            latest_run_id TEXT,
            idempotency_key TEXT,
            created_at TEXT NOT NULL,
            UNIQUE(company_id, idempotency_key)
        );
        CREATE TABLE IF NOT EXISTS contract_jobs (
            job_id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            status TEXT NOT NULL,
            attempts INTEGER NOT NULL,
            error_code TEXT,
            created_at TEXT NOT NULL,
            completed_at TEXT
        );
        CREATE TABLE IF NOT EXISTS contract_runs (
            run_id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            status TEXT NOT NULL,
            method TEXT NOT NULL,
            extractor_version TEXT NOT NULL,
            partial INTEGER NOT NULL,
            result_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS contract_artifacts (
            artifact_id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            run_id TEXT NOT NULL,
            artifact_type TEXT NOT NULL,
            path TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS contract_approvals (
            approval_id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            run_id TEXT NOT NULL,
            reviewer_id TEXT NOT NULL,
            decision TEXT NOT NULL,
            reason TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )
    connection.commit()


def _validate_signature(content: bytes, extension: str) -> bool:
    if extension == ".pdf":
        return content.startswith(b"%PDF-")
    if extension == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if extension in {".jpg", ".jpeg"}:
        return content.startswith(b"\xff\xd8\xff")
    if extension in {".docx", ".xlsx"}:
        return content.startswith(b"PK\x03\x04")
    return True


def _validate_upload(filename: str, content_type: str | None, content: bytes) -> tuple[str, str]:
    extension = Path(filename).suffix.lower()
    if not filename or extension in VIDEO_EXTENSIONS or (
        content_type and content_type.lower().startswith("video/")
    ):
        raise HTTPException(status_code=415, detail={"code": "UNSUPPORTED_FILE_TYPE"})
    expected_mime = ACCEPTED_TYPES.get(extension) or (
        content_type or "application/octet-stream"
    )
    if extension in ACCEPTED_TYPES and content_type not in {
        expected_mime,
        "application/octet-stream",
        "text/plain" if extension == ".csv" else expected_mime,
    }:
        raise HTTPException(status_code=415, detail={"code": "UNSUPPORTED_FILE_TYPE"})
    if not _validate_signature(content, extension):
        raise HTTPException(status_code=422, detail={"code": "INVALID_FILE_SIGNATURE"})
    return extension, expected_mime


def _source_reference(location: str) -> dict[str, str]:
    return {"location": location}


def _normalized_result(
    document_id: str,
    company_id: str,
    filename: str,
    mime_type: str,
    file_size: int,
    checksum: str,
    run_id: str,
    report: dict,
    records: list[dict],
    method: str,
    artifact_ids: dict[str, str],
) -> dict:
    status = report["status"]
    errors = report["validation"]["issues"]
    content_units = [
        {
            "unit_id": f"{run_id}-unit-{index}",
            "unit_type": "table" if "data" in record else "text",
            "content": record.get("data", record.get("content", "")),
            "source_references": [_source_reference(record.get("location", "document"))],
        }
        for index, record in enumerate(records, start=1)
    ]
    text = report.get("extracted_text")
    if text and not content_units:
        content_units.append({
            "unit_id": f"{run_id}-unit-1",
            "unit_type": "text",
            "content": text,
            "source_references": [{"source": filename}],
        })
    error_items = [
        {"code": "EXTRACTION_FAILED", "severity": issue["severity"], "message": issue["issue"],
         "source_reference": {"location": issue["location"]}}
        for issue in errors if issue["severity"] == "error"
    ]
    warning_items = [
        {"code": "PARTIAL_EXTRACTION", "severity": issue["severity"], "message": issue["issue"],
         "source_reference": {"location": issue["location"]}}
        for issue in errors if issue["severity"] == "warning"
    ]
    eligible = status == "completed" or (status == "completed_with_warnings" and not error_items)
    return {
        "schema_version": SCHEMA_VERSION,
        "document_id": document_id,
        "company_id": company_id,
        "filename": filename,
        "file_type": mime_type,
        "document_status": status,
        "rag_eligibility": {
            "eligible": eligible,
            "reason_code": "VALID_EXTRACTION" if eligible else (
                "EXTRACTION_FAILED" if status == "failed" else "REVIEW_REQUIRED"
            ),
        },
        "extraction": {
            "extraction_run_id": run_id,
            "method": method,
            "extractor_version": EXTRACTOR_VERSION,
            "partial": bool(warning_items),
        },
        "metadata": {
            "reporting_period_start": None,
            "reporting_period_end": None,
            "document_type": None,
            "language": None,
            "file_size_bytes": file_size,
            "sha256": checksum,
        },
        "content_units": content_units,
        "artifacts": {key: {"artifact_id": value} for key, value in artifact_ids.items()},
        "warnings": warning_items,
        "errors": error_items,
    }


def _persist_artifacts(document_id: str, run_id: str, storage_path: str, report: dict) -> dict[str, str]:
    artifact_directory = pipeline.STORAGE_ROOT / "contract-artifacts" / run_id
    artifact_directory.mkdir(parents=True, exist_ok=True)
    artifacts = {
        "original_file": Path(storage_path),
        "markdown": artifact_directory / "markdown.md",
        "html": artifact_directory / "document.html",
        "metadata_json": artifact_directory / "metadata.json",
    }
    ocr_artifacts = report.get("_ocr_artifacts") or {}
    artifacts["markdown"].write_text(
        ocr_artifacts.get("markdown", report.get("extracted_text", "")),
        encoding="utf-8",
    )
    artifacts["html"].write_text(ocr_artifacts.get("html", ""), encoding="utf-8")
    artifacts["metadata_json"].write_text(
        json.dumps(ocr_artifacts.get("metadata", report), ensure_ascii=True, indent=2),
        encoding="utf-8",
    )
    ids = {key: str(uuid4()) for key in artifacts}
    with _connect() as connection:
        for artifact_type, path in artifacts.items():
            connection.execute(
                "INSERT INTO contract_artifacts VALUES (?, ?, ?, ?, ?)",
                (ids[artifact_type], document_id, run_id, artifact_type, str(path)),
            )
    return ids


def _process_run(document_id: str, company_id: str, filename: str, mime_type: str, content: bytes, file_size: int, checksum: str) -> tuple[str, dict]:
    run_id = str(uuid4())
    report, structured_records, _issues = pipeline.build_ingestion_report(content, filename, company_id, run_id)
    storage_path = str(pipeline.STORAGE_ROOT / f"{document_id}{Path(filename).suffix.lower()}")
    artifact_ids = _persist_artifacts(document_id, run_id, storage_path, report)
    result = _normalized_result(
        document_id, company_id, filename, mime_type, file_size, checksum, run_id,
        report, structured_records, "chandra_vllm" if Path(filename).suffix.lower() in {".pdf", ".png", ".jpg", ".jpeg"} else "native",
        artifact_ids,
    )
    with _connect() as connection:
        connection.execute(
            "INSERT INTO contract_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (run_id, document_id, result["document_status"], result["extraction"]["method"],
             EXTRACTOR_VERSION, int(result["extraction"]["partial"]), json.dumps(result), _now()),
        )
    return run_id, result


async def register_document(uploaded_file: UploadFile, company_id: str, idempotency_key: str | None) -> dict:
    filename = Path((uploaded_file.filename or "").replace("\\", "/")).name
    content, file_hash = await pipeline._read_upload_file(uploaded_file)
    extension, mime_type = _validate_upload(filename, uploaded_file.content_type, content)
    del extension
    with _connect() as connection:
        existing = None
        if idempotency_key:
            existing = connection.execute(
                "SELECT document_id, job_id FROM contract_documents JOIN contract_jobs USING(document_id) WHERE company_id = ? AND idempotency_key = ?",
                (company_id, idempotency_key),
            ).fetchone()
        if existing:
            return {"document_id": existing["document_id"], "job_id": existing["job_id"], "job_status": "completed"}
    document_id, job_id = str(uuid4()), str(uuid4())
    checksum = file_hash
    storage_path = pipeline.STORAGE_ROOT / f"{document_id}{Path(filename).suffix.lower()}"
    pipeline.STORAGE_ROOT.mkdir(parents=True, exist_ok=True)
    storage_path.write_bytes(content)
    with _connect() as connection:
        connection.execute(
            "INSERT INTO contract_documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (document_id, company_id, filename, mime_type, len(content), checksum, str(storage_path),
             "processing", None, idempotency_key, _now()),
        )
        connection.execute(
            "INSERT INTO contract_jobs VALUES (?, ?, ?, ?, ?, ?, ?)",
            (job_id, document_id, "processing", 1, None, _now(), None),
        )
    try:
        run_id, result = _process_run(document_id, company_id, filename, mime_type, content, len(content), checksum)
        with _connect() as connection:
            connection.execute("UPDATE contract_documents SET status = ?, latest_run_id = ? WHERE document_id = ?", (result["document_status"], run_id, document_id))
            connection.execute("UPDATE contract_jobs SET status = ?, completed_at = ? WHERE job_id = ?", ("completed", _now(), job_id))
        return {"document_id": document_id, "job_id": job_id, "job_status": "completed"}
    except Exception:
        with _connect() as connection:
            connection.execute("UPDATE contract_documents SET status = ? WHERE document_id = ?", ("failed", document_id))
            connection.execute("UPDATE contract_jobs SET status = ?, error_code = ?, completed_at = ? WHERE job_id = ?", ("failed", "EXTRACTION_FAILED", _now(), job_id))
        raise


def get_job(company_id: str | None, job_id: str) -> dict | None:
    with _connect() as connection:
        query = "SELECT j.* FROM contract_jobs j JOIN contract_documents d USING(document_id) WHERE j.job_id = ?"
        params: tuple = (job_id,)
        if company_id is not None:
            query += " AND d.company_id = ?"
            params += (company_id,)
        row = connection.execute(query, params).fetchone()
    if row is None:
        return None
    return {"job_id": row["job_id"], "document_id": row["document_id"], "job_status": row["status"], "attempts": row["attempts"], "error_code": row["error_code"], "created_at": row["created_at"], "completed_at": row["completed_at"]}


def get_document(company_id: str | None, document_id: str) -> dict | None:
    with _connect() as connection:
        query = "SELECT * FROM contract_documents WHERE document_id = ?"
        params: tuple = (document_id,)
        if company_id is not None:
            query += " AND company_id = ?"
            params += (company_id,)
        row = connection.execute(query, params).fetchone()
        if row is None:
            return None
        run = connection.execute("SELECT result_json FROM contract_runs WHERE run_id = ?", (row["latest_run_id"],)).fetchone()
    result = json.loads(run["result_json"]) if run else None
    return {"document_id": document_id, "company_id": row["company_id"], "filename": row["filename"], "file_type": row["mime_type"], "document_status": row["status"], "latest_extraction_run_id": row["latest_run_id"], "rag_eligibility": result["rag_eligibility"] if result else {"eligible": False, "reason_code": "PROCESSING"}}


def get_result(company_id: str, document_id: str) -> dict | None:
    document = get_document(company_id, document_id)
    if not document or not document["latest_extraction_run_id"]:
        return None
    with _connect() as connection:
        row = connection.execute("SELECT result_json FROM contract_runs WHERE run_id = ? AND document_id = ?", (document["latest_extraction_run_id"], document_id)).fetchone()
    if not row:
        return None
    result = json.loads(row["result_json"])
    if not result["rag_eligibility"]["eligible"]:
        raise HTTPException(status_code=409, detail={"code": result["rag_eligibility"]["reason_code"]})
    return result


def list_documents(company_id: str | None, rag_eligible: bool, cursor: int, limit: int) -> dict:
    limit = min(max(limit, 1), 100)
    with _connect() as connection:
        query = "SELECT document_id FROM contract_documents"
        params: tuple = ()
        if company_id is not None:
            query += " WHERE company_id = ?"
            params += (company_id,)
        query += " ORDER BY created_at LIMIT ? OFFSET ?"
        params += (limit + 1, max(cursor, 0))
        rows = connection.execute(query, params).fetchall()
    items = []
    for row in rows[:limit]:
        document = get_document(company_id, row["document_id"])
        if not rag_eligible or document["rag_eligibility"]["eligible"]:
            items.append(document)
    return {"items": items, "next_cursor": str(cursor + limit) if len(rows) > limit else None}


def approve_document(company_id: str, document_id: str, run_id: str, reviewer_id: str, reason: str) -> dict | None:
    document = get_document(company_id, document_id)
    if not document:
        return None
    with _connect() as connection:
        run = connection.execute("SELECT result_json FROM contract_runs WHERE run_id = ? AND document_id = ?", (run_id, document_id)).fetchone()
        if not run:
            raise HTTPException(status_code=409, detail={"code": "RUN_NOT_FOUND"})
        result = json.loads(run["result_json"])
        decision = "approved"
        result["rag_eligibility"] = {"eligible": True, "reason_code": "REVIEW_APPROVED"}
        result["document_status"] = "completed_with_warnings"
        connection.execute("INSERT INTO contract_approvals VALUES (?, ?, ?, ?, ?, ?, ?)", (str(uuid4()), document_id, run_id, reviewer_id, decision, reason, _now()))
        connection.execute("UPDATE contract_runs SET status = ?, result_json = ? WHERE run_id = ?", ("completed_with_warnings", json.dumps(result), run_id))
        connection.execute("UPDATE contract_documents SET status = ? WHERE document_id = ?", ("completed_with_warnings", document_id))
    return result


def artifact_response(company_id: str | None, document_id: str, artifact_type: str) -> FileResponse | None:
    if artifact_type not in ARTIFACT_TYPES:
        raise HTTPException(status_code=404, detail={"code": "ARTIFACT_NOT_FOUND"})
    with _connect() as connection:
        query = "SELECT a.path, a.artifact_type FROM contract_artifacts a JOIN contract_documents d USING(document_id) WHERE a.document_id = ? AND a.artifact_type = ?"
        params: tuple = (document_id, artifact_type)
        if company_id is not None:
            query += " AND d.company_id = ?"
            params += (company_id,)
        row = connection.execute(query + " ORDER BY a.rowid DESC LIMIT 1", params).fetchone()
    if not row or not Path(row["path"]).is_file():
        return None
    return FileResponse(row["path"])


def reprocess_document(company_id: str | None, document_id: str) -> dict | None:
    with _connect() as connection:
        query = "SELECT * FROM contract_documents WHERE document_id = ?"
        params: tuple = (document_id,)
        if company_id is not None:
            query += " AND company_id = ?"
            params += (company_id,)
        row = connection.execute(query, params).fetchone()
    if row is None:
        return None
    company_id = row["company_id"]
    content = Path(row["storage_path"]).read_bytes()
    run_id, result = _process_run(
        document_id,
        company_id,
        row["filename"],
        row["mime_type"],
        content,
        row["file_size"],
        row["sha256"],
    )
    with _connect() as connection:
        connection.execute(
            "UPDATE contract_documents SET status = ?, latest_run_id = ? WHERE document_id = ?",
            (result["document_status"], run_id, document_id),
        )
    return {
        "document_id": document_id,
        "extraction_run_id": run_id,
        "document_status": result["document_status"],
    }
