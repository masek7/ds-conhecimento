import os
from pathlib import Path
from typing import List
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent.parent.parent
STORAGE_DIR = Path(os.getenv("STORAGE_PATH", BASE_DIR / "storage"))
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_ALLOWED_ORIGINS: List[str] = [
    "http://127.0.0.1:8000",
    "http://localhost:8000",
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:4174",
    "http://localhost:4174",
    "http://testserver",
]


def _parse_allowed_origins() -> List[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "").strip()
    if not raw:
        return list(DEFAULT_ALLOWED_ORIGINS)
    parsed = [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]
    return parsed if parsed else list(DEFAULT_ALLOWED_ORIGINS)


DEFAULT_INSECURE_SECRETS = {
    "corporative-secure-secret-key-change-in-prod",
    "ds-conhecimento-corporate-secret-key-di-santinni-2026",
    "troque-por-uma-chave-aleatoria-segura-com-64-caracteres",
    "troque-por-uma-chave-secreta-forte-em-producao",
    "changeme",
    "secret",
}


def _parse_cookie_secure() -> bool:
    raw_cookie_secure = os.getenv("COOKIE_SECURE")
    if raw_cookie_secure is not None and raw_cookie_secure.strip() != "":
        return raw_cookie_secure.strip().lower() in ("1", "true", "yes")
    env_mode = os.getenv("ENVIRONMENT", "development").strip().lower()
    if env_mode in ("production", "prod"):
        return True
    return False


class Settings(BaseModel):
    PROJECT_NAME: str = "Sistema de Manuais e Procedimentos Corporativos"
    VERSION: str = "0.1.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").strip().lower()
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR.as_posix()}/manuais.db")
    STORAGE_PATH: Path = STORAGE_DIR
    MAX_IMAGE_SIZE_MB: int = 10
    MAX_DOC_SIZE_MB: int = 50
    MAX_VIDEO_SIZE_MB: int = 100
    SECRET_KEY: str = os.getenv("SECRET_KEY", "corporative-secure-secret-key-change-in-prod")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))
    COOKIE_SECURE: bool = _parse_cookie_secure()
    ALLOWED_ORIGINS: List[str] = _parse_allowed_origins()

    def validate_production_settings(self) -> None:
        if self.ENVIRONMENT in ("production", "prod") and os.getenv("TESTING") != "1":
            if self.SECRET_KEY in DEFAULT_INSECURE_SECRETS or len(self.SECRET_KEY.strip()) < 32:
                raise RuntimeError(
                    "SECRET_KEY insegura ou padrão detectada em ENVIRONMENT=production. "
                    "Defina uma SECRET_KEY forte com pelo menos 32 caracteres."
                )


settings = Settings()
