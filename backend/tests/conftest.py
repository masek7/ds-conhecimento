"""Configuração global do Pytest para isolar os testes do banco `manuais.db` e do `storage/` real."""

import os
import shutil
import tempfile
from pathlib import Path

_TEST_ROOT_DIR = Path(tempfile.mkdtemp(prefix="ds_conhecimento_test_"))
_TEST_DB_PATH = _TEST_ROOT_DIR / "test_manuais.db"
_TEST_STORAGE_DIR = _TEST_ROOT_DIR / "storage"
_TEST_STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Define DATABASE_URL e STORAGE_PATH antes que qualquer módulo importe app.core.config/database
os.environ.setdefault("TESTING", "1")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH.as_posix()}"
os.environ["STORAGE_PATH"] = str(_TEST_STORAGE_DIR)


def pytest_sessionfinish(session, exitstatus):
    """Remove o diretório temporário de testes ao final da execução."""
    try:
        from app.core.database import engine
        engine.dispose()
    except Exception:
        pass
    shutil.rmtree(_TEST_ROOT_DIR, ignore_errors=True)
