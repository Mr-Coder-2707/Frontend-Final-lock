import hashlib
import json
import logging
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile
from opentelemetry import trace

lazy from dataset_loader import load_dataset
lazy from document_loader import extract_records
lazy from ocr import extract_with_chandra
from settings import (
    INGESTION_MAX_FILE_SIZE,
    OCR_MAX_RETRIES,
    OCR_SERVICE_URL,
    OCR_TIMEOUT_SECONDS,
    STORAGE_ROOT,
)

logger = logging.getLogger("carbo_guard.ingestion")
tracer = trace.get_tracer("carbo_guard.ingestion")

SUPPORTED_TYPES = {
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".json": "application/json",
    ".trec": "text/plain",
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".heic": "image/heic",
    ".heif": "image/heif",
}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"}
VIDEO_EXTENSIONS = {
    ".3g2", ".3gp", ".avi", ".flv", ".m2ts", ".m4v", ".mkv", ".mov",
    ".mp4", ".mpeg", ".mpg", ".mts", ".ogv", ".ts", ".vob", ".webm", ".wmv",
}
DATABASE_PATH = Path(__file__).resolve().parent / "pipeline.db"


def _is_video_upload(extension: str, content_type: str | None) -> bool:
    return extension in VIDEO_EXTENSIONS or bool(
        content_type and content_type.lower().startswith("video/")
    )


def migrate() -> None:
    with sqlite3.connect(DATABASE_PATH) as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS uploads (
                id TEXT PRIMARY KEY,
                company_id TEXT NOT NULL,
                filename TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                file_hash TEXT NOT NULL,
                storage_path TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(company_id, file_hash)
            )"""
        )
        connection.execute(
            """CREATE TABLE IF NOT EXISTS structured_records (
                upload_id TEXT PRIMARY KEY REFERENCES uploads(id),
                company_id TEXT NOT NULL,
                records_json TEXT NOT NULL,
                issues_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )
        connection.execute(
            """CREATE TABLE IF NOT EXISTS ingestion_reports (
                upload_id TEXT PRIMARY KEY REFERENCES uploads(id),
                company_id TEXT NOT NULL,
                report_json TEXT NOT NULL,
                extracted_text TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            )"""
        )
        connection.execute(
            """CREATE TABLE IF NOT EXISTS upload_batches (
                batch_id TEXT PRIMARY KEY,
                company_id TEXT NOT NULL,
                status TEXT NOT NULL,
                total_files INTEGER NOT NULL,
                completed_files INTEGER NOT NULL DEFAULT 0,
                failed_files INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )"""
        )
        connection.execute(
            """CREATE TABLE IF NOT EXISTS upload_items (
                file_id TEXT PRIMARY KEY,
                batch_id TEXT NOT NULL REFERENCES upload_batches(batch_id),
                company_id TEXT NOT NULL,
                filename TEXT NOT NULL,
                staged_path TEXT NOT NULL,
                status TEXT NOT NULL,
                progress INTEGER NOT NULL DEFAULT 100,
                document_id TEXT,
                job_id TEXT,
                error TEXT,
                created_at TEXT NOT NULL
            )"""
        )
        from contract import ensure_schema

        ensure_schema(connection)
        connection.commit()


async def _read_upload_file(uploaded_file: UploadFile) -> tuple[bytes, str]:
    content = await uploaded_file.read(INGESTION_MAX_FILE_SIZE + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > INGESTION_MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File exceeds the configured size limit.")
    return content, hashlib.sha256(content).hexdigest()


async def ingest_file(uploaded_file: UploadFile, company_id: str) -> dict:
    raw_filename = (uploaded_file.filename or "").replace("\\", "/")
    filename = Path(raw_filename).name
    extension = Path(filename).suffix.lower()
    known_mime = SUPPORTED_TYPES.get(extension)
    expected_mime = known_mime or (
        uploaded_file.content_type or "application/octet-stream"
    )
    if not filename or _is_video_upload(extension, uploaded_file.content_type):
        raise HTTPException(status_code=415, detail="Unsupported file type or MIME type.")
    if known_mime and uploaded_file.content_type not in {
        known_mime,
        "application/octet-stream",
        "text/plain" if extension == ".csv" else known_mime,
    }:
        raise HTTPException(status_code=415, detail="Unsupported file type or MIME type.")

    content, file_hash = await _read_upload_file(uploaded_file)

    with tracer.start_as_current_span("ingestion.process") as span:
        span.set_attribute("ingestion.company_id", company_id)
        span.set_attribute("ingestion.filename", filename)
        with sqlite3.connect(DATABASE_PATH) as connection:
            existing = connection.execute(
                "SELECT id, company_id, filename, mime_type, file_size, file_hash, storage_path, created_at "
            "FROM uploads WHERE company_id = ? AND file_hash = ?",
            (company_id, file_hash),
            ).fetchone()
        if existing:
            logger.info("duplicate upload", extra={"company_id": company_id, "upload_id": existing[0]})
            # Re-extract duplicates so reports created by an earlier pipeline
            # version receive the current count and store-all behavior.
            report, structured_records, issues = build_ingestion_report(
                content, filename, company_id, existing[0]
            )
            extracted_text = report.pop("_extracted_text", "")
            ocr_artifacts = report.pop("_ocr_artifacts", None)
            report["created_at"] = existing[7]
            _store_ingestion_result_file(report)
            _store_ocr_artifacts(existing[0], ocr_artifacts)
            with sqlite3.connect(DATABASE_PATH) as connection:
                connection.execute(
                    "INSERT OR REPLACE INTO structured_records VALUES (?, ?, ?, ?, ?)",
                    (existing[0], company_id, json.dumps(structured_records, default=str), json.dumps(issues), existing[7]),
                )
                connection.execute(
                    "INSERT OR REPLACE INTO ingestion_reports VALUES (?, ?, ?, ?, ?)",
                    (existing[0], company_id, json.dumps(report), extracted_text, existing[7]),
                )
            return report

        upload_id = str(uuid4())
        storage_directory = "images" if extension in IMAGE_EXTENSIONS else ""
        storage_path = str(Path(storage_directory) / f"{upload_id}{extension}") if storage_directory else f"{upload_id}{extension}"
        STORAGE_ROOT.mkdir(parents=True, exist_ok=True)
        (STORAGE_ROOT / storage_path).parent.mkdir(parents=True, exist_ok=True)
        (STORAGE_ROOT / storage_path).write_bytes(content)
        report, structured_records, issues = build_ingestion_report(
            content, filename, company_id, upload_id
        )
        extracted_text = report.pop("_extracted_text", "")
        ocr_artifacts = report.pop("_ocr_artifacts", None)
        created_at = datetime.now(timezone.utc).isoformat()
        report["created_at"] = created_at
        report_json = json.dumps(report, ensure_ascii=True, indent=2)
        _store_ingestion_result_file(report)
        _store_ocr_artifacts(upload_id, ocr_artifacts)
        with sqlite3.connect(DATABASE_PATH) as connection:
            connection.execute(
                "INSERT INTO uploads VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (upload_id, company_id, filename, expected_mime, len(content), file_hash, storage_path, created_at),
            )
            connection.execute(
                "INSERT INTO structured_records VALUES (?, ?, ?, ?, ?)",
                (
                    upload_id,
                    company_id,
                    json.dumps(structured_records, ensure_ascii=True, default=str),
                    json.dumps(issues, ensure_ascii=True),
                    created_at,
                ),
            )
            connection.execute(
                "INSERT INTO ingestion_reports VALUES (?, ?, ?, ?, ?)",
                (upload_id, company_id, report_json, extracted_text, created_at),
            )
        logger.info("upload processed", extra={"company_id": company_id, "upload_id": upload_id})
        return report


def _response(row, report: dict) -> dict:
    validation = report.get("validation", {})
    return {
        "file_id": row[0],
        "company_id": row[1],
        "filename": row[2],
        "file_type": Path(row[2]).suffix.lower().lstrip("."),
        "status": "completed_with_warnings" if validation.get("errors_count", 0) or validation.get("warnings_count", 0) else "completed",
        "processing_summary": report.get("processing_summary", {"records_extracted": 0, "records_stored": 0, "records_rejected": 0}),
        "outputs": {
            "structured_data_id": row[0] if report.get("processing_summary", {}).get("records_stored", 0) else None,
            "extracted_text_id": row[0] if report.get("extracted_text") else None,
            "original_file_stored": True,
        },
        "validation": report.get("validation", {"is_valid": True, "errors_count": 0, "warnings_count": 0, "issues": []}),
        "created_at": row[7],
    }


def _issue(location: str, field: str, message: str, severity: str) -> dict[str, str]:
    return {"location": location, "field": field, "issue": message, "severity": severity}


def build_ingestion_report(
    content: bytes, filename: str, company_id: str, upload_id: str
) -> tuple[dict, list[dict], list[dict]]:
    try:
        records, extraction_error = extract_records(content, filename)
    except Exception as error:
        records, extraction_error = [], f"Could not process file: {error}"
    issues: list[dict] = []
    structured_records: list[dict] = []
    extracted_text = ""
    ocr_artifacts = None
    suffix = Path(filename).suffix.lower()
    should_use_ocr = bool(OCR_SERVICE_URL) and suffix in IMAGE_EXTENSIONS | {".pdf"}
    if suffix == ".docx" and extraction_error and OCR_SERVICE_URL:
        should_use_ocr = True
    if should_use_ocr:
        try:
            ocr_result = extract_with_chandra(
                content,
                filename,
                OCR_SERVICE_URL,
                OCR_TIMEOUT_SECONDS,
                OCR_MAX_RETRIES,
            )
            extracted_text = ocr_result.markdown.strip()
            ocr_artifacts = {
                "markdown": ocr_result.markdown,
                "html": ocr_result.html,
                "metadata": ocr_result.metadata,
            }
            if suffix == ".docx":
                extraction_error = None
        except Exception as error:
            issues.append(_issue("file", "*", f"Could not process file with Chandra OCR: {error}", "error"))
    if extraction_error:
        issues.append(_issue("file", "*", extraction_error, "error"))
    elif records:
        structured_records = [
            {"location": record.location, "data": record.values}
            for record in records
        ]
    elif not should_use_ocr and suffix not in IMAGE_EXTENSIONS:
        try:
            documents = load_dataset(content, filename)
            extracted_text = "\n".join(document.text for document in documents).strip()
        except Exception as error:
            issues.append(_issue("file", "*", f"Could not process file: {error}", "error"))
    errors = sum(issue["severity"] == "error" for issue in issues)
    warnings = sum(issue["severity"] == "warning" for issue in issues)
    extracted_count = len(records)
    stored_count = len(structured_records)
    processing_failed = bool(
        extraction_error
        or (should_use_ocr and not ocr_artifacts)
        or (
            not records
            and not extracted_text
            and any(issue["severity"] == "error" and issue["location"] == "file" for issue in issues)
        )
    )
    report = {
        "file_id": upload_id,
        "company_id": company_id,
        "filename": filename,
        "file_type": Path(filename).suffix.lower().lstrip("."),
        "processing_summary": {
            "records_extracted": extracted_count,
            "records_stored": stored_count,
            "records_rejected": extracted_count - stored_count,
        },
        "validation": {
            "is_valid": errors == 0,
            "errors_count": errors,
            "warnings_count": warnings,
            "issues": issues,
        },
        "extracted_text": extracted_text,
    }
    report = _response(
        (upload_id, company_id, filename, "", 0, "", "", datetime.now(timezone.utc).isoformat()),
        report,
    )
    report["_extracted_text"] = extracted_text
    report["_ocr_artifacts"] = ocr_artifacts
    report["status"] = "failed" if processing_failed else "completed"
    return report, structured_records, issues


def get_report(company_id: str | None, upload_id: str) -> dict | None:
    with sqlite3.connect(DATABASE_PATH) as connection:
        if company_id is None:
            row = connection.execute(
                "SELECT upload_id, report_json, created_at FROM ingestion_reports WHERE upload_id = ?",
                (upload_id,),
            ).fetchone()
        else:
            row = connection.execute(
                "SELECT upload_id, report_json, created_at "
                "FROM ingestion_reports WHERE company_id = ? AND upload_id = ?",
                (company_id, upload_id),
            ).fetchone()
    if row is None:
        return None
    return {
        "id": row[0],
        "report": json.loads(row[1]),
        "created_at": row[2],
    }


def ingestion_result_path(upload_id: str) -> Path:
    return STORAGE_ROOT / "json" / f"{upload_id}.json"


def _store_ingestion_result_file(report: dict) -> Path:
    result_path = ingestion_result_path(report["file_id"])
    result_path.parent.mkdir(parents=True, exist_ok=True)
    result_path.write_text(json.dumps(report, ensure_ascii=True, indent=2), encoding="utf-8")
    return result_path


def _store_ocr_artifacts(upload_id: str, artifacts: dict | None) -> None:
    if not artifacts:
        return
    artifact_directory = STORAGE_ROOT / "artifacts" / upload_id
    artifact_directory.mkdir(parents=True, exist_ok=True)
    (artifact_directory / "markdown.md").write_text(artifacts["markdown"], encoding="utf-8")
    (artifact_directory / "document.html").write_text(artifacts["html"], encoding="utf-8")
    (artifact_directory / "metadata.json").write_text(
        json.dumps(artifacts["metadata"], ensure_ascii=True, indent=2),
        encoding="utf-8",
    )


def get_ingestion_result(company_id: str | None, upload_id: str) -> dict | None:
    # The database check enforces tenant ownership before the private artifact is read.
    try:
        UUID(upload_id)
    except (ValueError, TypeError, AttributeError):
        return None
    stored = get_report(company_id, upload_id)
    if stored is None:
        return None
    result_path = ingestion_result_path(upload_id)
    if not result_path.is_file():
        _store_ingestion_result_file(stored["report"])
    return json.loads(result_path.read_text(encoding="utf-8"))
