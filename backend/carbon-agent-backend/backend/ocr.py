import json
from dataclasses import dataclass
from typing import Any

import httpx


@dataclass(frozen=True)
class OCRResult:
    markdown: str
    html: str
    metadata: dict[str, Any]


def extract_with_chandra(
    content: bytes,
    filename: str,
    endpoint: str,
    timeout_seconds: float,
    retries: int,
) -> OCRResult:
    """Call the configured Chandra/vLLM adapter and normalize its response."""
    last_error: Exception | None = None
    for attempt in range(retries + 1):
        try:
            with httpx.Client(timeout=timeout_seconds) as client:
                response = client.post(
                    endpoint,
                    files={"file": (filename, content)},
                    data={"ocr_output_method": "vllm"},
                )
                response.raise_for_status()
                payload = response.json()
            return _normalize_response(payload)
        except (httpx.HTTPError, json.JSONDecodeError, TypeError, ValueError) as error:
            last_error = error
            if attempt == retries:
                break
    raise RuntimeError(f"Chandra OCR request failed after {retries + 1} attempts.") from last_error


def _normalize_response(payload: Any) -> OCRResult:
    if not isinstance(payload, dict):
        raise ValueError("Chandra OCR response must be a JSON object.")
    markdown = payload.get("markdown") or payload.get("text") or ""
    html = payload.get("html") or ""
    metadata = payload.get("metadata") or {}
    if not isinstance(markdown, str) or not isinstance(html, str) or not isinstance(metadata, dict):
        raise ValueError("Chandra OCR response contains invalid artifact types.")
    return OCRResult(markdown=markdown, html=html, metadata=metadata)
