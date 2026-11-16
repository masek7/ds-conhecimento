import os
import unittest
from unittest.mock import patch

from app.core.database import Base, engine, SessionLocal
from app.models.entities import Department, Document, User
from app.seed import seed_database


class TestSeedSafety(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database(force=True)

    def test_seed_database_does_not_wipe_existing_documents_on_startup(self):
        db = SessionLocal()
        try:
            admin = db.query(User).filter_by(username="admin").first()
            dept_ti = db.query(Department).filter_by(slug="ti").first()

            custom_doc = Document(
                title="Manual Real Preservado",
                slug="manual-real-preservado",
                department_id=dept_ti.id,
                owner_user_id=admin.id,
                status="published",
            )
            db.add(custom_doc)
            db.commit()
            custom_id = custom_doc.id
        finally:
            db.close()

        # Simula startup normal do servidor uvicorn (TESTING != '1')
        with patch.dict(os.environ, {"TESTING": "0"}):
            seed_database(force=False)

        db_check = SessionLocal()
        try:
            preserved = db_check.query(Document).filter_by(id=custom_id).first()
            self.assertIsNotNone(preserved)
            self.assertEqual(preserved.slug, "manual-real-preservado")
            db_check.query(Document).filter_by(id=custom_id).delete()
            db_check.commit()
        finally:
            db_check.close()
