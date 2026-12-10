import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def load_local_environment() -> None:
    candidates = (
        BASE_DIR.parent / "frontend" / ".env.local",
        BASE_DIR.parent / ".env.local",
        BASE_DIR.parent / "frontend" / ".env",
        BASE_DIR.parent / ".env",
        Path.cwd() / ".env.local",
        Path.cwd() / ".env",
    )
    loaded: set[Path] = set()
    for environment_file in candidates:
        environment_file = environment_file.resolve()
        if environment_file in loaded:
            continue
        loaded.add(environment_file)
        if not environment_file.is_file():
            continue
        for line in environment_file.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                name, value = line.split("=", 1)
                os.environ.setdefault(name.strip(), value.strip().strip("\"'"))


load_local_environment()
INGESTION_MAX_FILE_SIZE = int(os.getenv("INGESTION_MAX_FILE_SIZE", str(50 * 1024 * 1024)))
STORAGE_ROOT = Path(
    os.getenv("INGESTION_STORAGE_ROOT", str(BASE_DIR / "storage" / "ingestion"))
)
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'pipeline.db'}")
OCR_SERVICE_URL = os.getenv("OCR_SERVICE_URL", "").strip()
OCR_TIMEOUT_SECONDS = float(os.getenv("OCR_TIMEOUT_SECONDS", "120"))
OCR_MAX_RETRIES = int(os.getenv("OCR_MAX_RETRIES", "2"))
SUPABASE_URL = os.getenv("NEXT_PUBLIC_SUPABASE_URL", "").strip()
SUPABASE_PUBLISHABLE_KEY = os.getenv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "").strip()
