import asyncio
import logging
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from mimetypes import guess_type
from pathlib import Path
from tempfile import NamedTemporaryFile
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers
from opentelemetry import trace

from contract import _now, register_document
from pipeline import DATABASE_PATH, INGESTION_MAX_FILE_SIZE
from settings import STORAGE_ROOT

logger = logging.getLogger("carbo_guard.multi_upload")
tracer = trace.get_tracer("carbo_guard.multi_upload")
executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="carbo-upload")
KNOWN_CONTENT_TYPES = {
    ".md": "text/markdown",
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".csv": "text/csv",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def _connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def _create_batch(company_id: str, batch_id: str | None, total_files: int) -> str:
    actual_batch_id = batch_id or str(uuid4())
    with _connect() as connection:
        existing = connection.execute(
            "SELECT company_id, total_files FROM upload_batches WHERE batch_id = ?",
            (actual_batch_id,),
        ).fetchone()
        if existing:
            if existing["company_id"] != company_id:
                raise HTTPException(status_code=403, detail="Batch does not belong to this company.")
            if existing["total_files"] != total_files:
                raise HTTPException(status_code=409, detail="Batch file count cannot change.")
        else:
            connection.execute(
                "INSERT INTO upload_batches VALUES (?, ?, ?, ?, 0, 0, ?)",
                (actual_batch_id, company_id, "processing", total_files, _now()),
            )
    return actual_batch_id


async def queue_files(
    files: list[UploadFile],
    company_id: str,
    batch_id: str | None = None,
) -> dict[str, object]:
    if not files:
        raise HTTPException(status_code=400, detail="At least one file is required.")
    actual_batch_id = _create_batch(company_id, batch_id, len(files))
    (STORAGE_ROOT / "queued").mkdir(parents=True, exist_ok=True)
    items: list[dict[str, object]] = []

    for uploaded_file in files:
        filename = Path((uploaded_file.filename or "").replace("\\", "/")).name
        file_id = str(uuid4())
        try:
            if not filename:
                raise ValueError("Filename is required.")
            content = await uploaded_file.read(INGESTION_MAX_FILE_SIZE + 1)
            if not content:
                raise ValueError("File is empty.")
            if len(content) > INGESTION_MAX_FILE_SIZE:
                raise ValueError("File exceeds the configured size limit.")
            with NamedTemporaryFile(
                mode="wb",
                suffix=Path(filename).suffix.lower(),
                prefix=f"{file_id}-",
                dir=STORAGE_ROOT / "queued",
                delete=False,
            ) as staged:
                staged.write(content)
                staged_path = staged.name
            _insert_item(file_id, actual_batch_id, company_id, filename, staged_path, "pending")
            executor.submit(_process_item, file_id)
            items.append({"file_id": file_id, "filename": filename, "status": "pending"})
        except (OSError, ValueError) as error:
            _insert_item(file_id, actual_batch_id, company_id, filename or "unnamed", "", "failed", str(error))
            items.append({"file_id": file_id, "filename": filename or "unnamed", "status": "failed", "error": str(error)})

    _refresh_batch(actual_batch_id)
    return {"batch_id": actual_batch_id, "files": items}


def _insert_item(
    file_id: str,
    batch_id: str,
    company_id: str,
    filename: str,
    staged_path: str,
    status: str,
    error: str | None = None,
) -> None:
    with _connect() as connection:
        connection.execute(
            "INSERT INTO upload_items VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)",
            (file_id, batch_id, company_id, filename, staged_path, status, 100 if status == "failed" else 0, error, _now()),
        )


def _process_item(file_id: str) -> None:
    with _connect() as connection:
        item = connection.execute(
            "SELECT * FROM upload_items WHERE file_id = ?", (file_id,)
        ).fetchone()
    if item is None:
        return
    _update_item(file_id, status="processing", progress=100)
    try:
        with tracer.start_as_current_span("upload.process") as span:
            span.set_attribute("upload.batch_id", item["batch_id"])
            span.set_attribute("upload.file_id", file_id)
            span.set_attribute("upload.filename", item["filename"])
            with Path(item["staged_path"]).open("rb") as source:
                content_type = KNOWN_CONTENT_TYPES.get(
                    Path(item["filename"]).suffix.lower(),
                    guess_type(item["filename"])[0] or "application/octet-stream",
                )
                result = asyncio.run(
                    register_document(
                        UploadFile(
                            file=source,
                            filename=item["filename"],
                            headers=Headers({"content-type": content_type}),
                        ),
                        item["company_id"],
                        None,
                    )
                )
        _update_item(
            file_id,
            status="completed",
            document_id=result.get("document_id"),
            job_id=result.get("job_id"),
            progress=100,
        )
        Path(item["staged_path"]).unlink(missing_ok=True)
    except Exception:
        _update_item(file_id, status="failed", error="File processing failed.", progress=100)
        logger.exception(
            "file processing failed",
            extra={"batch_id": item["batch_id"], "upload_file_id": file_id},
        )
    finally:
        _refresh_batch(item["batch_id"])


def _update_item(file_id: str, **fields: object) -> None:
    assignments = ", ".join(f"{key} = ?" for key in fields)
    with _connect() as connection:
        connection.execute(
            f"UPDATE upload_items SET {assignments} WHERE file_id = ?",
            (*fields.values(), file_id),
        )


def _refresh_batch(batch_id: str) -> None:
    with _connect() as connection:
        counts = connection.execute(
            "SELECT COUNT(*) AS total, SUM(status = 'completed') AS completed, SUM(status = 'failed') AS failed FROM upload_items WHERE batch_id = ?",
            (batch_id,),
        ).fetchone()
        batch = connection.execute(
            "SELECT total_files FROM upload_batches WHERE batch_id = ?", (batch_id,)
        ).fetchone()
        if not batch:
            return
        total = counts["total"] or 0
        completed = counts["completed"] or 0
        failed = counts["failed"] or 0
        terminal = completed + failed
        status = "completed" if total == batch["total_files"] and terminal == total and not failed else (
            "failed" if total == batch["total_files"] and terminal == total else "processing"
        )
        connection.execute(
            "UPDATE upload_batches SET status = ?, completed_files = ?, failed_files = ? WHERE batch_id = ?",
            (status, completed, failed, batch_id),
        )


def get_batch(batch_id: str, company_id: str | None) -> dict[str, object] | None:
    with _connect() as connection:
        if company_id is None:
            batch = connection.execute("SELECT * FROM upload_batches WHERE batch_id = ?", (batch_id,)).fetchone()
        else:
            batch = connection.execute(
                "SELECT * FROM upload_batches WHERE batch_id = ? AND company_id = ?",
                (batch_id, company_id),
            ).fetchone()
        if not batch:
            return None
        files = connection.execute(
            "SELECT file_id, filename, status, progress, document_id, job_id, error FROM upload_items WHERE batch_id = ? ORDER BY created_at",
            (batch_id,),
        ).fetchall()
    return {
        "batch_id": batch["batch_id"],
        "status": batch["status"],
        "total_files": batch["total_files"],
        "completed_files": batch["completed_files"],
        "failed_files": batch["failed_files"],
        "files": [dict(file) for file in files],
    }


def get_file(file_id: str, company_id: str | None) -> dict[str, object] | None:
    with _connect() as connection:
        query = "SELECT file_id, batch_id, filename, status, progress, document_id, job_id, error FROM upload_items WHERE file_id = ?"
        params: tuple = (file_id,)
        if company_id is not None:
            query += " AND company_id = ?"
            params += (company_id,)
        item = connection.execute(query, params).fetchone()
    return dict(item) if item else None


def retry_file(file_id: str, company_id: str | None) -> dict[str, object] | None:
    with _connect() as connection:
        query = "SELECT * FROM upload_items WHERE file_id = ?"
        params: tuple = (file_id,)
        if company_id is not None:
            query += " AND company_id = ?"
            params += (company_id,)
        item = connection.execute(query, params).fetchone()
    if item is None:
        return None
    if item["status"] != "failed":
        raise HTTPException(status_code=409, detail="Only failed files can be retried.")
    if not item["staged_path"] or not Path(item["staged_path"]).is_file():
        raise HTTPException(status_code=410, detail="The original staged file is no longer available.")
    _update_item(file_id, status="pending", error=None, progress=0)
    executor.submit(_process_item, file_id)
    return get_file(file_id, company_id)


def list_uploads(company_id: str | None, limit: int = 50) -> list[dict[str, object]]:
    query = "SELECT file_id, batch_id, company_id, filename, status, progress, document_id, job_id, error, created_at FROM upload_items"
    params: tuple = ()
    if company_id is not None:
        query += " WHERE company_id = ?"
        params = (company_id,)
    query += " ORDER BY created_at DESC LIMIT ?"
    params += (limit,)
    with _connect() as connection:
        rows = connection.execute(query, params).fetchall()
    return [dict(row) for row in rows]
