import os
from pathlib import Path


def test_settings_loads_without_auth_configuration():
    import settings

    assert not hasattr(settings, "CLERK_PUBLISHABLE_KEY")
    assert settings.INGESTION_MAX_FILE_SIZE == 50 * 1024 * 1024


def test_settings_environment_loader_does_not_override_process_environment(tmp_path, monkeypatch):
    import settings

    monkeypatch.setenv("OCR_TIMEOUT_SECONDS", "30")
    environment_file = tmp_path / ".env.local"
    environment_file.write_text("OCR_TIMEOUT_SECONDS=120\n", encoding="utf-8")
    original_cwd = Path.cwd()
    try:
        os.chdir(tmp_path)
        settings.load_local_environment()
    finally:
        os.chdir(original_cwd)
    assert os.environ["OCR_TIMEOUT_SECONDS"] == "30"
