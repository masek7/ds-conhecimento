import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from fastapi import HTTPException
from sqlalchemy import text

from app.core.config import Settings
from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Media, Document
from app.api import (
    is_cookie_secure_enabled,
    login,
    LoginRequest,
    serve_media,
    _LOGIN_ATTEMPTS,
)


class TestProdHardening(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        _LOGIN_ATTEMPTS.clear()

    def tearDown(self):
        _LOGIN_ATTEMPTS.clear()
        self.db.close()

    def test_sqlite_wal_and_pragmas_enabled(self):
        if not str(engine.url).startswith("sqlite"):
            self.skipTest("Pragmas específicos do SQLite")
        with engine.connect() as conn:
            journal_mode = conn.execute(text("PRAGMA journal_mode;")).scalar()
            foreign_keys = conn.execute(text("PRAGMA foreign_keys;")).scalar()
            busy_timeout = conn.execute(text("PRAGMA busy_timeout;")).scalar()
        self.assertEqual(str(journal_mode).lower(), "wal")
        self.assertEqual(int(foreign_keys), 1)
        self.assertGreaterEqual(int(busy_timeout), 5000)

    def test_production_secret_key_validation(self):
        with patch.dict(os.environ, {"TESTING": "0"}, clear=False):
            insecure_settings = Settings()
            insecure_settings.ENVIRONMENT = "production"
            insecure_settings.SECRET_KEY = "corporative-secure-secret-key-change-in-prod"
            with self.assertRaises(RuntimeError):
                insecure_settings.validate_production_settings()

            secure_settings = Settings()
            secure_settings.ENVIRONMENT = "production"
            secure_settings.SECRET_KEY = "a-very-strong-production-secret-key-with-more-than-32-chars"
            secure_settings.validate_production_settings()

    def test_cookie_secure_respects_explicit_false_for_internal_http_and_true_override(self):
        with patch.dict(os.environ, {"ENVIRONMENT": "production", "COOKIE_SECURE": "false"}, clear=False):
            self.assertFalse(is_cookie_secure_enabled())

        with patch.dict(os.environ, {"ENVIRONMENT": "production", "COOKIE_SECURE": "true"}, clear=False):
            self.assertTrue(is_cookie_secure_enabled())

    def test_login_rate_limiter_blocks_after_10_failures(self):
        fake_request = SimpleNamespace(
            client=SimpleNamespace(host="10.0.0.99"),
            headers={},
        )
        for _ in range(10):
            with self.assertRaises(HTTPException) as ctx:
                login(
                    req=LoginRequest(username="admin", password="wrong-password"),
                    request=fake_request,
                    db=self.db,
                )
            self.assertEqual(ctx.exception.status_code, 401)

        with self.assertRaises(HTTPException) as ctx_429:
            login(
                req=LoginRequest(username="admin", password="wrong-password"),
                request=fake_request,
                db=self.db,
            )
        self.assertEqual(ctx_429.exception.status_code, 429)

    def test_media_endpoint_enforces_document_read_rbac(self):
        doc_rh = self.db.query(Document).filter(Document.slug == "manual-onboarding").first()
        if not doc_rh:
            doc_rh = self.db.query(Document).first()
        user = self.db.query(User).filter(User.username != "admin").first()
        self.assertIsNotNone(doc_rh)
        self.assertIsNotNone(user)

        media = Media(
            document_id=doc_rh.id,
            storage_key="nonexistent-test-key.png",
            original_filename="test.png",
            mime_type="image/png",
            size_bytes=123,
            sha256="0" * 64,
            uploaded_by=user.id,
        )
        self.db.add(media)
        self.db.commit()
        try:
            with patch("app.api.check_document_access", return_value=False):
                with self.assertRaises(HTTPException) as ctx:
                    serve_media(media_id="nonexistent-test-key", user=user, db=self.db)
                self.assertEqual(ctx.exception.status_code, 403)
        finally:
            self.db.delete(media)
            self.db.commit()


if __name__ == "__main__":
    unittest.main()
