import asyncio
import sqlite3
import time
from io import BytesIO
from pathlib import Path

from fastapi import UploadFile

import multi_upload
import pipeline


def _wait_for_status(batch_id: str, company_id: str, expected: str) -> dict:
    deadline = time.time() + 5
    while time.time() < deadline:
        result = multi_upload.get_batch(batch_id, company_id)
        if result and result["status"] == expected:
            return result
        time.sleep(0.05)
    raise AssertionError(f"batch did not reach {expected}")


def test_batch_processes_files_independently_and_retries_failed_file(monkeypatch, tmp_path):
    database_path = tmp_path / "pipeline.db"
    storage_root = tmp_path / "storage"
    monkeypatch.setattr(pipeline, "DATABASE_PATH", database_path)
    monkeypatch.setattr(multi_upload, "DATABASE_PATH", database_path)
    monkeypatch.setattr(multi_upload, "STORAGE_ROOT", storage_root)
    pipeline.migrate()
    attempts: dict[str, int] = {}

    async def fake_register(uploaded_file, company_id, _idempotency_key):
        if uploaded_file.filename == "report.csv":
            assert uploaded_file.content_type == "text/csv"
        attempts[uploaded_file.filename] = attempts.get(uploaded_file.filename, 0) + 1
        if uploaded_file.filename == "retry.txt" and attempts[uploaded_file.filename] == 1:
            raise RuntimeError("expected test failure")
        return {"document_id": f"doc-{uploaded_file.filename}", "job_id": "job-1"}

    monkeypatch.setattr(multi_upload, "register_document", fake_register)
    files = [
        UploadFile(file=BytesIO(b"ok"), filename="report.csv"),
        UploadFile(file=BytesIO(b"retry"), filename="retry.txt"),
    ]
    result = asyncio.run(multi_upload.queue_files(files, "company-1"))
    batch_id = result["batch_id"]
    failed = _wait_for_status(batch_id, "company-1", "failed")
    assert failed["completed_files"] == 1
    assert failed["failed_files"] == 1
    retry_id = next(item["file_id"] for item in failed["files"] if item["filename"] == "retry.txt")

    multi_upload.retry_file(retry_id, "company-1")
    completed = _wait_for_status(batch_id, "company-1", "completed")
    assert completed["completed_files"] == 2
    assert completed["failed_files"] == 0
    assert not list((storage_root / "queued").glob("*"))
    assert multi_upload.get_batch(batch_id, "other-company") is None
