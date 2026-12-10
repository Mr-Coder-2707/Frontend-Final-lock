import csv
import io
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class LoadedDocument:
    source_name: str
    text: str
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class ExtractedRecord:
    values: dict[str, Any]
    location: str


def _column_headers(values: list[Any], width: int | None = None) -> list[str]:
    headers = []
    used: set[str] = set()
    for index in range(max(width or 0, len(values))):
        label = str(values[index]).strip() if index < len(values) and values[index] is not None else ""
        base = label or f"column_{index + 1}"
        candidate = base
        duplicate_number = 2
        while candidate in used:
            candidate = f"{base}_{duplicate_number}"
            duplicate_number += 1
        headers.append(candidate)
        used.add(candidate)
    return headers


def _row_values(headers: list[str], values: list[Any]) -> dict[str, Any]:
    return {
        header: values[index] if index < len(values) else ""
        for index, header in enumerate(headers)
    }


def _plain_json(value: Any) -> str:
    if isinstance(value, dict):
        return " ".join(f"{key} {_plain_json(item)}" for key, item in value.items())
    if isinstance(value, list):
        return " ".join(_plain_json(item) for item in value)
    return str(value)


def load_document(content: bytes, filename: str, extension: str | None = None) -> LoadedDocument:
    suffix = (extension or Path(filename).suffix).lower()
    if suffix in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"}:
        return LoadedDocument(
            filename,
            "",
            {"extension": suffix, "characters": 0, "content_type": "image"},
        )
    if suffix in {".txt", ".md", ".csv"}:
        if suffix == ".csv":
            rows = csv.reader(io.StringIO(content.decode("utf-8-sig")))
            text = "\n".join(" ".join(row) for row in rows)
        else:
            text = content.decode("utf-8-sig")
    elif suffix == ".json":
        text = _plain_json(json.loads(content.decode("utf-8")))
    elif suffix == ".pdf":
        try:
            from pypdf import PdfReader
        except ImportError as error:
            raise RuntimeError("PDF ingestion requires the pypdf dependency.") from error
        reader = PdfReader(io.BytesIO(content))
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
    elif suffix == ".docx":
        try:
            from docx import Document
        except ImportError as error:
            raise RuntimeError("DOCX ingestion requires the python-docx dependency.") from error
        document = Document(io.BytesIO(content))
        text = "\n".join(paragraph.text for paragraph in document.paragraphs)
    elif suffix == ".xlsx":
        try:
            from openpyxl import load_workbook
        except ImportError as error:
            raise RuntimeError("XLSX ingestion requires the openpyxl dependency.") from error
        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        text = "\n".join(
            " ".join(str(cell.value or "") for cell in row)
            for sheet in workbook.worksheets
            for row in sheet.iter_rows()
        )
    else:
        raise ValueError(f"Unsupported document extension: {suffix or '<none>'}")
    return LoadedDocument(filename, text, {"extension": suffix, "characters": len(text)})


def load_trec(content: bytes, filename: str = "dataset.trec") -> list[LoadedDocument]:
    source = content.decode("utf-8-sig")
    documents = []
    for match in re.finditer(r"<DOC>(.*?)</DOC>", source, flags=re.IGNORECASE | re.DOTALL):
        block = match.group(1)
        docno = re.search(r"<DOCNO>\s*(.*?)\s*</DOCNO>", block, flags=re.IGNORECASE | re.DOTALL)
        text = re.sub(r"<DOCNO>.*?</DOCNO>", " ", block, flags=re.IGNORECASE | re.DOTALL)
        text = re.sub(r"<[^>]+>", " ", text)
        text = re.sub(r"\s+", " ", text).strip()
        documents.append(
            LoadedDocument(docno.group(1).strip() if docno else filename, text, {"format": "trec"})
        )
    return documents


def extract_records(content: bytes, filename: str) -> tuple[list[ExtractedRecord], str | None]:
    """Extract tabular records while preserving source locations."""
    suffix = Path(filename).suffix.lower()
    if suffix == ".json":
        payload = json.loads(content.decode("utf-8-sig"))
        items = payload if isinstance(payload, list) else [payload]
        return [
            ExtractedRecord(
                item if isinstance(item, dict) else {"value": item},
                f"record {index}",
            )
            for index, item in enumerate(items, start=1)
        ], None
    if suffix == ".csv":
        rows = list(csv.reader(io.StringIO(content.decode("utf-8-sig"))))
        if not rows:
            return [], None
        width = max(len(row) for row in rows)
        headers = _column_headers(rows[0], width)
        records = []
        for row_number, row in enumerate(rows[1:], start=2):
            if not any(cell.strip() for cell in row):
                continue
            values = _row_values(headers, [cell.strip() for cell in row])
            records.append(ExtractedRecord(values, f"row {row_number}"))
        return records, None
    if suffix == ".xlsx":
        try:
            from openpyxl import load_workbook
        except ImportError as error:
            raise RuntimeError("XLSX ingestion requires the openpyxl dependency.") from error
        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=False)
        cached_workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        records = []
        try:
            for sheet, cached_sheet in zip(workbook.worksheets, cached_workbook.worksheets):
                rows = list(sheet.iter_rows(values_only=True))
                cached_rows = list(cached_sheet.iter_rows(values_only=True))
                if not rows:
                    continue
                width = max(len(row) for row in rows)
                headers = _column_headers(list(rows[0]), width)
                for row_number, row in enumerate(rows[1:], start=2):
                    if not any(value not in (None, "") and str(value).strip() for value in row):
                        continue
                    values = _row_values(headers, list(row))
                    cached_row = cached_rows[row_number - 1] if row_number - 1 < len(cached_rows) else ()
                    cached_values = _row_values(headers, list(cached_row))
                    for header, value in list(values.items()):
                        if isinstance(value, str) and value.startswith("="):
                            values[header] = {
                                "formula": value,
                                "cached_value": cached_values.get(header),
                            }
                    records.append(ExtractedRecord(values, f"{sheet.title}, row {row_number}"))
        finally:
            workbook.close()
            cached_workbook.close()
        return records, None
    if suffix == ".docx":
        try:
            from docx import Document
        except ImportError as error:
            raise RuntimeError("DOCX ingestion requires the python-docx dependency.") from error
        document = Document(io.BytesIO(content))
        records = []
        for table_number, table in enumerate(document.tables, start=1):
            rows = [[cell.text.strip() for cell in row.cells] for row in table.rows]
            if not rows:
                continue
            width = max(len(row) for row in rows)
            headers = _column_headers(rows[0], width)
            for row_number, row in enumerate(rows[1:], start=2):
                if not any(cell for cell in row):
                    continue
                values = _row_values(headers, row)
                records.append(ExtractedRecord(values, f"Table {table_number}, row {row_number}"))
        return records, None
    if suffix == ".pdf":
        try:
            import pdfplumber
        except ImportError:
            # pypdf text extraction remains available when the optional table
            # parser is absent; do not fail a readable PDF for this feature.
            return [], None
        records = []
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            table_number = 0
            for page_number, page in enumerate(pdf.pages, start=1):
                for table in page.extract_tables() or []:
                    rows = [row or [] for row in table]
                    if not rows:
                        continue
                    table_number += 1
                    headers = [str(value or "").strip() for value in rows[0]]
                    width = max(len(row) for row in rows)
                    headers = _column_headers(rows[0], width)
                    for row_number, row in enumerate(rows[1:], start=2):
                        cells = [str(value or "").strip() for value in row]
                        if not any(cells):
                            continue
                        values = _row_values(headers, cells)
                        records.append(
                            ExtractedRecord(values, f"Page {page_number}, table {table_number}, row {row_number}")
                        )
        return records, None
    return [], None
