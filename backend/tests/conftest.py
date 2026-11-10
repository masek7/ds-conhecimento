import os
import sys
import tempfile
from pathlib import Path

# Configura banco de dados e storage temporário e portável para toda a suíte de testes
TEST_TEMP_DIR = Path(tempfile.gettempdir()) / "ds_conhecimento_tests"
TEST_TEMP_DIR.mkdir(parents=True, exist_ok=True)
TEST_DB_PATH = TEST_TEMP_DIR / "test_suite_global.db"
TEST_STORAGE_PATH = TEST_TEMP_DIR / "test_storage"
TEST_STORAGE_PATH.mkdir(parents=True, exist_ok=True)

os.environ["TESTING"] = "1"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["STORAGE_PATH"] = str(TEST_STORAGE_PATH)

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
