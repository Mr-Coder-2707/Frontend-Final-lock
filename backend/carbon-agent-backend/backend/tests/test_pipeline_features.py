import json
import asyncio
import subprocess
import sqlite3
import sys
from pathlib import Path

from fastapi import UploadFile
from fastapi import HTTPException
import pytest
from starlette.datastructures import Headers
from dataset_loader import load_dataset
from evaluation import (
    accuracy,
    average_precision,
    f1,
    mrr,
    ndcg,
    precision,
    recall,
)
from pipeline import get_ingestion_result, get_report, ingest_file, migrate


def test_python_315_native_lazy_imports_defer_utility_modules():
    script = (
        "import sys; import pipeline; "
        "targets = ('dataset_loader', 'document_loader'); "
        "assert not any(name in sys.modules for name in targets); "
        "pipeline.load_dataset; assert 'dataset_loader' in sys.modules; "
        "assert 'document_loader' not in sys.modules; "
        "pipeline.extract_records; assert 'document_loader' in sys.modules"
    )
    subprocess.run(
        [sys.executable, "-c", script],
        cwd=Path(__file__).resolve().parents[1],
        check=True,
        capture_output=True,
        text=True,
    )



def test_docx_table_records_keep_table_and_row_location():
    from docx import Document
    from document_loader import extract_records

    document = Document()
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "activity"
    table.cell(0, 1).text = "consumption"
    table.cell(1, 0).text = "electricity"
    table.cell(1, 1).text = "12"
    stream = __import__("io").BytesIO()
    document.save(stream)

    records, error = extract_records(stream.getvalue(), "activities.docx")

    assert error is None
    assert len(records) == 1
    assert records[0].location == "Table 1, row 2"
    assert records[0].values == {"activity": "electricity", "consumption": "12"}


def test_pdf_table_records_keep_page_and_row_location(monkeypatch):
    import sys
    from types import SimpleNamespace
    from document_loader import extract_records

    class FakePdf:
        pages = [SimpleNamespace(extract_tables=lambda: [[
            ["activity", "consumption"], ["electricity", "12"],
        ]])]

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

    monkeypatch.setitem(sys.modules, "pdfplumber", SimpleNamespace(open=lambda _source: FakePdf()))
    records, error = extract_records(b"pdf bytes", "activities.pdf")

    assert error is None
    assert len(records) == 1
    assert records[0].location == "Page 1, table 1, row 2"
    assert records[0].values == {"activity": "electricity", "consumption": "12"}


def test_pdf_extraction_falls_back_when_optional_table_parser_is_missing(monkeypatch):
    import sys
    from document_loader import extract_records

    monkeypatch.setitem(sys.modules, "pdfplumber", None)
    records, error = extract_records(b"pdf bytes", "plain.pdf")

    assert records == []
    assert error is None


def test_csv_preserves_duplicate_blank_and_extra_headers():
    from document_loader import extract_records

    records, error = extract_records(
        b",energy,energy\nsolar,12,13,extra\nwind,8,9", "activities.csv"
    )

    assert error is None
    assert records[0].values == {
        "column_1": "solar", "energy": "12", "energy_2": "13", "column_4": "extra",
    }
    assert records[1].values == {
        "column_1": "wind", "energy": "8", "energy_2": "9", "column_4": "",
    }


def test_json_array_records_are_counted_and_saved_per_upload(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    upload = UploadFile(
        filename="records.json",
        file=__import__("io").BytesIO(b'[{"activity":"solar"},{"activity":"wind"}]'),
        headers=Headers({"content-type": "application/json"}),
    )

    result = asyncio.run(ingest_file(upload, "company-1"))

    assert result["processing_summary"] == {
        "records_extracted": 2, "records_stored": 2, "records_rejected": 0,
    }
    with sqlite3.connect(pipeline.DATABASE_PATH) as connection:
        stored_records = json.loads(connection.execute(
            "SELECT records_json FROM structured_records WHERE upload_id = ?",
            (result["file_id"],),
        ).fetchone()[0])
    assert [row["data"]["activity"] for row in stored_records] == ["solar", "wind"]


@pytest.mark.parametrize(
    ("content", "content_type", "max_size", "expected_status"),
    [
        (b"", "text/csv", 100, 400),
        (b"12345", "text/csv", 4, 413),
        (b"source,value\na,1", "application/pdf", 100, 415),
    ],
)
def test_upload_rejects_empty_oversized_and_mime_mismatch(
    content, content_type, max_size, expected_status, monkeypatch
):
    import pipeline

    monkeypatch.setattr(pipeline, "INGESTION_MAX_FILE_SIZE", max_size)
    upload = UploadFile(
        filename="input.csv",
        file=__import__("io").BytesIO(content),
        headers=Headers({"content-type": content_type}),
    )

    with pytest.raises(HTTPException) as caught:
        asyncio.run(ingest_file(upload, "company-1"))

    assert caught.value.status_code == expected_status


@pytest.mark.parametrize(
    ("filename", "content_type"),
    [
        ("notes.md", "text/markdown"),
        ("archive.custom", "application/x-custom"),
    ],
)
def test_non_video_files_are_accepted_and_stored(
    filename, content_type, tmp_path, monkeypatch
):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    upload = UploadFile(
        filename=filename,
        file=__import__("io").BytesIO(b"# content"),
        headers=Headers({"content-type": content_type}),
    )

    result = asyncio.run(ingest_file(upload, "company-1"))

    assert result["filename"] == filename
    with sqlite3.connect(pipeline.DATABASE_PATH) as connection:
        assert connection.execute(
            "SELECT COUNT(*) FROM uploads WHERE id = ?", (result["file_id"],)
        ).fetchone()[0] == 1


@pytest.mark.parametrize(
    ("filename", "content_type"),
    [
        ("movie.mp4", "video/mp4"),
        ("movie.custom", "video/x-custom"),
    ],
)
def test_video_files_are_rejected(filename, content_type):
    upload = UploadFile(
        filename=filename,
        file=__import__("io").BytesIO(b"video"),
        headers=Headers({"content-type": content_type}),
    )

    with pytest.raises(HTTPException) as caught:
        asyncio.run(ingest_file(upload, "company-1"))

    assert caught.value.status_code == 415


def test_windows_path_filename_is_reduced_to_a_safe_basename(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    upload = UploadFile(
        filename=r"C:\private\energy.csv",
        file=__import__("io").BytesIO(b"activity\nsolar"),
        headers=Headers({"content-type": "text/csv"}),
    )

    result = asyncio.run(ingest_file(upload, "company-1"))

    assert result["filename"] == "energy.csv"
    assert result["processing_summary"]["records_stored"] == 1


def test_trec_dataset_loads_each_document():
    content = b"<DOC><DOCNO>doc-1</DOCNO><TEXT>Solar energy</TEXT></DOC>"
    documents = load_dataset(content, "collection.trec")
    assert [(document.source_name, document.text) for document in documents] == [
        ("doc-1", "Solar energy")
    ]


def test_evaluation_metrics():
    retrieved = ["a", "x", "b"]
    relevant = {"a", "b"}
    p = precision(retrieved, relevant)
    r = recall(retrieved, relevant)
    assert p == 2 / 3
    assert r == 1.0
    assert f1(p, r) == 0.8
    assert accuracy(["a", "b"], ["a", "b"]) == 1.0
    assert average_precision(retrieved, relevant) == (1 + 2 / 3) / 2
    assert 0 < ndcg(retrieved, relevant) <= 1
    assert mrr(retrieved, relevant) == 1.0


def test_upload_persists_report_for_authenticated_scope(tmp_path, monkeypatch):
    import pipeline

    database_path = tmp_path / "pipeline.db"
    monkeypatch.setattr(pipeline, "DATABASE_PATH", database_path)
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()

    upload = UploadFile(
        filename="energy.csv",
        file=__import__("io").BytesIO(b"source,energy\nsolar,42"),
        headers=Headers({"content-type": "text/csv"}),
    )
    result = asyncio.run(ingest_file(upload, "user-1"))
    report = get_report("user-1", result["file_id"])

    assert report is not None
    assert report["report"]["file_id"] == result["file_id"]
    assert report["report"]["processing_summary"]["records_extracted"] == 1
    result_file = tmp_path / "storage" / "json" / f"{result['file_id']}.json"
    assert json.loads(result_file.read_text(encoding="utf-8")) == result
    with sqlite3.connect(database_path) as connection:
        assert connection.execute("SELECT COUNT(*) FROM ingestion_reports").fetchone()[0] == 1


def test_upload_returns_structured_processing_contract(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    upload = UploadFile(
        filename="energy.csv",
        file=__import__("io").BytesIO(b"source,energy\nsolar,42"),
        headers=Headers({"content-type": "text/csv"}),
    )

    result = asyncio.run(ingest_file(upload, "company-1"))

    assert set(result) == {
        "file_id", "company_id", "filename", "file_type", "status",
        "processing_summary", "outputs", "validation", "created_at",
    }
    assert result["company_id"] == "company-1"
    assert result["file_type"] == "csv"
    assert result["status"] == "completed"
    assert result["processing_summary"] == {
        "records_extracted": 1,
        "records_stored": 1,
        "records_rejected": 0,
    }
    assert result["outputs"] == {
        "structured_data_id": result["file_id"],
        "extracted_text_id": None,
        "original_file_stored": True,
    }
    assert result["validation"]["is_valid"] is True
    assert result["processing_summary"]["records_extracted"] == (
        result["processing_summary"]["records_stored"] + result["processing_summary"]["records_rejected"]
    )
    assert not (tmp_path / "storage" / "tokens").exists()
    assert get_ingestion_result("company-1", result["file_id"]) == result


def test_duplicate_upload_refreshes_record_counts_and_database_records(tmp_path, monkeypatch):
    import pipeline

    database_path = tmp_path / "pipeline.db"
    monkeypatch.setattr(pipeline, "DATABASE_PATH", database_path)
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    content = b"source,energy\nsolar,42\nwind,18"

    first = UploadFile(
        filename="energy.csv", file=__import__("io").BytesIO(content),
        headers=Headers({"content-type": "text/csv"}),
    )
    original_result = asyncio.run(ingest_file(first, "company-1"))

    with sqlite3.connect(database_path) as connection:
        stale_report = dict(original_result)
        stale_report["processing_summary"] = {
            "records_extracted": 0, "records_stored": 0, "records_rejected": 0,
        }
        connection.execute(
            "UPDATE ingestion_reports SET report_json = ? WHERE upload_id = ?",
            (json.dumps(stale_report), original_result["file_id"]),
        )
        connection.execute(
            "UPDATE structured_records SET records_json = '[]' WHERE upload_id = ?",
            (original_result["file_id"],),
        )

    duplicate = UploadFile(
        filename="energy.csv", file=__import__("io").BytesIO(content),
        headers=Headers({"content-type": "text/csv"}),
    )
    refreshed_result = asyncio.run(ingest_file(duplicate, "company-1"))

    assert refreshed_result["file_id"] == original_result["file_id"]
    assert refreshed_result["processing_summary"] == {
        "records_extracted": 2, "records_stored": 2, "records_rejected": 0,
    }
    with sqlite3.connect(database_path) as connection:
        stored_rows = json.loads(connection.execute(
            "SELECT records_json FROM structured_records WHERE upload_id = ?",
            (original_result["file_id"],),
        ).fetchone()[0])
    assert len(stored_rows) == refreshed_result["processing_summary"]["records_stored"]


def test_invalid_tabular_record_is_stored_without_rejection(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    upload = UploadFile(
        filename="energy.csv",
        file=__import__("io").BytesIO(b"consumption\nnot-a-number\n7\n7"),
        headers=Headers({"content-type": "text/csv"}),
    )

    result = asyncio.run(ingest_file(upload, "company-1"))

    assert result["status"] == "completed"
    assert result["processing_summary"] == {
        "records_extracted": 3, "records_stored": 3, "records_rejected": 0,
    }
    assert result["validation"] == {
        "is_valid": True, "errors_count": 0, "warnings_count": 0, "issues": [],
    }
    with sqlite3.connect(pipeline.DATABASE_PATH) as connection:
        records = json.loads(connection.execute(
            "SELECT records_json FROM structured_records WHERE upload_id = ?",
            (result["file_id"],),
        ).fetchone()[0])
    assert len(records) == 3
    assert records[1]["data"] == records[2]["data"]


def test_text_upload_stores_extracted_text_reference_without_tokenization(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    upload = UploadFile(
        filename="notes.txt",
        file=__import__("io").BytesIO(b"Useful extracted company text."),
        headers=Headers({"content-type": "text/plain"}),
    )

    result = asyncio.run(ingest_file(upload, "company-1"))

    assert result["outputs"]["extracted_text_id"] == result["file_id"]
    with sqlite3.connect(pipeline.DATABASE_PATH) as connection:
        text = connection.execute("SELECT extracted_text FROM ingestion_reports").fetchone()[0]
    assert text == "Useful extracted company text."


def test_unreadable_upload_returns_failed_status_and_validation_issue(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()
    upload = UploadFile(
        filename="broken.pdf",
        file=__import__("io").BytesIO(b"not a valid PDF"),
        headers=Headers({"content-type": "application/pdf"}),
    )

    result = asyncio.run(ingest_file(upload, "company-1"))

    assert result["status"] == "failed"
    assert result["validation"]["is_valid"] is False
    assert result["validation"]["errors_count"] == 1
    assert result["validation"]["issues"][0]["location"] == "file"


def test_all_supported_image_formats_are_stored_in_image_directory(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    migrate()

    def image_extraction_must_not_run(*_args, **_kwargs):
        raise AssertionError("Image ingestion must not attempt text or OCR extraction.")

    monkeypatch.setattr(pipeline, "load_dataset", image_extraction_must_not_run)

    for extension, mime_type in pipeline.SUPPORTED_TYPES.items():
        if extension not in pipeline.IMAGE_EXTENSIONS:
            continue
        upload = UploadFile(
            filename=f"image{extension}",
            file=__import__("io").BytesIO(b"image bytes"),
            headers=Headers({"content-type": mime_type}),
        )
        result = asyncio.run(ingest_file(upload, f"company-{extension}"))
        assert result["status"] == "completed"
        assert result["processing_summary"] == {
            "records_extracted": 0, "records_stored": 0, "records_rejected": 0,
        }
        assert result["outputs"]["extracted_text_id"] is None
        with sqlite3.connect(pipeline.DATABASE_PATH) as connection:
            storage_path = connection.execute(
                "SELECT storage_path FROM uploads WHERE id = ?", (result["file_id"],)
            ).fetchone()[0]
        assert storage_path.startswith("images\\")
        assert (tmp_path / "storage" / storage_path).exists()


def test_feature_15_contract_creates_document_job_and_normalized_result(tmp_path, monkeypatch):
    import contract
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    upload = UploadFile(
        filename="energy.csv",
        file=__import__("io").BytesIO(b"source,energy\nsolar,42"),
        headers=Headers({"content-type": "text/csv"}),
    )

    created = asyncio.run(contract.register_document(upload, "company-1", "retry-1"))
    assert created["job_status"] == "completed"
    document = contract.get_document("company-1", created["document_id"])
    result = contract.get_result("company-1", created["document_id"])

    assert document["document_status"] == "completed"
    assert result["schema_version"] == "1.0"
    assert result["document_id"] == created["document_id"]
    assert result["rag_eligibility"] == {
        "eligible": True,
        "reason_code": "VALID_EXTRACTION",
    }
    assert result["content_units"][0]["source_references"] == [{"location": "row 2"}]
    assert set(result["artifacts"]) == {"original_file", "markdown", "html", "metadata_json"}

    retry = UploadFile(
        filename="energy.csv",
        file=__import__("io").BytesIO(b"source,energy\nsolar,42"),
        headers=Headers({"content-type": "text/csv"}),
    )
    duplicate = asyncio.run(contract.register_document(retry, "company-1", "retry-1"))
    assert duplicate["document_id"] == created["document_id"]


def test_feature_15_contract_blocks_failed_result(tmp_path, monkeypatch):
    import contract
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    upload = UploadFile(
        filename="broken.pdf",
        file=__import__("io").BytesIO(b"%PDF-not-readable"),
        headers=Headers({"content-type": "application/pdf"}),
    )

    created = asyncio.run(contract.register_document(upload, "company-1", None))

    with pytest.raises(HTTPException) as caught:
        contract.get_result("company-1", created["document_id"])
    assert caught.value.status_code == 409
    assert caught.value.detail == {"code": "EXTRACTION_FAILED"}


def test_configured_chandra_ocr_persists_markdown_html_and_metadata(
    tmp_path, monkeypatch
):
    import pipeline
    from ocr import OCRResult

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    monkeypatch.setattr(pipeline, "OCR_SERVICE_URL", "http://ocr.test/ocr")
    monkeypatch.setattr(
        pipeline,
        "extract_with_chandra",
        lambda *_args, **_kwargs: OCRResult(
            markdown="# Solar",
            html="<h1>Solar</h1>",
            metadata={"pages": 1, "language": "en"},
        ),
    )
    migrate()

    upload = UploadFile(
        filename="scan.png",
        file=__import__("io").BytesIO(b"image bytes"),
        headers=Headers({"content-type": "image/png"}),
    )
    result = asyncio.run(ingest_file(upload, "company-1"))
    artifact_directory = tmp_path / "storage" / "artifacts" / result["file_id"]

    assert result["status"] == "completed"
    assert result["outputs"]["extracted_text_id"] == result["file_id"]
    assert (artifact_directory / "markdown.md").read_text() == "# Solar"
    assert (artifact_directory / "document.html").read_text() == "<h1>Solar</h1>"
    assert json.loads((artifact_directory / "metadata.json").read_text()) == {
        "pages": 1,
        "language": "en",
    }


def test_configured_chandra_failure_is_explicit(tmp_path, monkeypatch):
    import pipeline

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    monkeypatch.setattr(pipeline, "OCR_SERVICE_URL", "http://ocr.test/ocr")
    monkeypatch.setattr(
        pipeline,
        "extract_with_chandra",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(RuntimeError("service unavailable")),
    )
    migrate()

    upload = UploadFile(
        filename="scan.png",
        file=__import__("io").BytesIO(b"image bytes"),
        headers=Headers({"content-type": "image/png"}),
    )
    result = asyncio.run(ingest_file(upload, "company-1"))

    assert result["status"] == "failed"
    assert result["validation"]["errors_count"] == 1
    assert "Chandra OCR" in result["validation"]["issues"][0]["issue"]


def test_feature_15_ocr_artifacts_are_exposed_by_type(tmp_path, monkeypatch):
    import contract
    import pipeline
    from ocr import OCRResult

    monkeypatch.setattr(pipeline, "DATABASE_PATH", tmp_path / "pipeline.db")
    monkeypatch.setattr(pipeline, "STORAGE_ROOT", tmp_path / "storage")
    monkeypatch.setattr(pipeline, "OCR_SERVICE_URL", "http://ocr.test")
    monkeypatch.setattr(
        pipeline,
        "extract_with_chandra",
        lambda *_args, **_kwargs: OCRResult("# OCR", "<p>OCR</p>", {"language": "ar"}),
    )
    upload = UploadFile(
        filename="scan.png",
        file=__import__("io").BytesIO(b"\x89PNG\r\n\x1a\nimage"),
        headers=Headers({"content-type": "image/png"}),
    )

    created = asyncio.run(contract.register_document(upload, "company-1", None))
    artifact_response = contract.artifact_response("company-1", created["document_id"], "html")
    assert Path(artifact_response.path).read_text(encoding="utf-8") == "<p>OCR</p>"
