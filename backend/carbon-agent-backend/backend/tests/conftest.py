import sys
from pathlib import Path

import pytest


BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


@pytest.fixture(autouse=True)
def isolate_database(tmp_path, monkeypatch):
    import authentication
    import multi_upload
    import pipeline

    database_path = tmp_path / "pipeline.sqlite"
    monkeypatch.setattr(pipeline, "DATABASE_PATH", database_path)
    monkeypatch.setattr(authentication, "DATABASE_PATH", database_path)
    monkeypatch.setattr(multi_upload, "DATABASE_PATH", database_path)
