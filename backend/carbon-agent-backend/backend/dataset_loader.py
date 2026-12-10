from pathlib import Path

lazy from document_loader import LoadedDocument, load_document, load_trec


def load_dataset(content: bytes, filename: str) -> list[LoadedDocument]:
    suffix = Path(filename).suffix.lower()
    if suffix in {".trec", ".trecweb", ".sgml"}:
        return load_trec(content, filename)
    return [load_document(content, filename)]
