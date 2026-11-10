import os
from pathlib import Path
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent.parent.parent
STORAGE_DIR = Path(os.getenv("STORAGE_PATH", BASE_DIR / "storage"))
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

class Settings(BaseModel):
    PROJECT_NAME: str = "Sistema de Manuais e Procedimentos Corporativos"
    VERSION: str = "0.1.0"
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR.as_posix()}/manuais.db")
    STORAGE_PATH: Path = STORAGE_DIR
    MAX_IMAGE_SIZE_MB: int = 10
    MAX_DOC_SIZE_MB: int = 50
    MAX_VIDEO_SIZE_MB: int = 100
    SECRET_KEY: str = os.getenv("SECRET_KEY", "corporative-secure-secret-key-change-in-prod")

settings = Settings()
