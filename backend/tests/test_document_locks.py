import unittest
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException

from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Document, DocumentLock, DocumentEditQueue, DocumentVersion
from app.api import (
    acquire_document_lock,
    heartbeat_document_lock,
    release_document_lock,
    join_document_edit_queue,
    leave_document_edit_queue,
    get_document_lock_status,
    save_document_draft,
    transition_document,
    SaveDraftRequest,
    TransitionRequest,
)


class TestDocumentLocks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.gestora_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.doc = self.db.query(Document).filter_by(slug="politica-gestao-senhas").first()
        self._cleanup_locks()

    def tearDown(self):
        self._cleanup_locks()
        self.db.close()

    def _cleanup_locks(self):
        if self.doc:
            self.db.query(DocumentLock).filter_by(document_id=self.doc.id).delete()
            self.db.query(DocumentEditQueue).filter_by(document_id=self.doc.id).delete()
            self.db.commit()

    def test_lock_acquire_conflict_heartbeat_queue_and_release(self):
        # 1. Admin adquire lock
        res_a = acquire_document_lock(doc_id=self.doc.id, user=self.admin, db=self.db)
        self.assertTrue(res_a["locked"])
        self.assertTrue(res_a["held_by_me"])
        self.assertEqual(res_a["locked_by"]["user_id"], self.admin.id)

        # 2. Mariana (gestora TI com permissão de edição) recebe 423 ao tentar adquirir
        with self.assertRaises(HTTPException) as ctx_lock:
            acquire_document_lock(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)
        self.assertEqual(ctx_lock.exception.status_code, 423)
        self.assertEqual(ctx_lock.exception.detail["locked_by"]["user_id"], self.admin.id)

        # 3. Mariana também é bloqueada ao tentar save_document_draft diretamente (423)
        latest_ver = (
            self.db.query(DocumentVersion)
            .filter_by(document_id=self.doc.id)
            .order_by(DocumentVersion.version_number.desc())
            .first()
        )
        with self.assertRaises(HTTPException) as ctx_save:
            save_document_draft(
                doc_id=self.doc.id,
                req=SaveDraftRequest(
                    content_markdown="# Tentativa concorrente",
                    expected_version=latest_ver.version_number if latest_ver else None,
                ),
                user=self.gestora_ti,
                db=self.db,
            )
        self.assertEqual(ctx_save.exception.status_code, 423)

        # 4. Admin envia heartbeat e renova expiração
        hb = heartbeat_document_lock(doc_id=self.doc.id, user=self.admin, db=self.db)
        self.assertTrue(hb["held_by_me"])

        # Mariana recebe 409 ao tentar heartbeat sem possuir o lock
        with self.assertRaises(HTTPException) as ctx_hb:
            heartbeat_document_lock(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)
        self.assertEqual(ctx_hb.exception.status_code, 409)

        # 5. Mariana entra e sai da fila, depois entra novamente
        q_join = join_document_edit_queue(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)
        self.assertTrue(q_join["in_queue"])
        self.assertEqual(q_join["queue_position"], 1)
        self.assertEqual(q_join["queue_count"], 1)

        q_leave = leave_document_edit_queue(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)
        self.assertFalse(q_leave["in_queue"])
        self.assertEqual(q_leave["queue_count"], 0)

        join_document_edit_queue(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)

        # 6. Admin libera o lock -> Mariana vê disponível e adquire (saindo da fila)
        rel = release_document_lock(doc_id=self.doc.id, user=self.admin, db=self.db)
        self.assertTrue(rel["released"])

        status_b = get_document_lock_status(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)
        self.assertFalse(status_b["locked"])
        self.assertTrue(status_b["can_acquire"])

        res_b = acquire_document_lock(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)
        self.assertTrue(res_b["held_by_me"])
        self.assertFalse(res_b["in_queue"])
        self.assertEqual(res_b["queue_count"], 0)

    def test_expired_lock_is_automatically_cleaned_up(self):
        acquire_document_lock(doc_id=self.doc.id, user=self.admin, db=self.db)
        lock = self.db.query(DocumentLock).filter_by(document_id=self.doc.id).first()
        lock.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        self.db.commit()

        # Mariana consegue adquirir imediatamente porque o lock anterior expirou
        res_b = acquire_document_lock(doc_id=self.doc.id, user=self.gestora_ti, db=self.db)
        self.assertTrue(res_b["held_by_me"])
        self.assertEqual(res_b["locked_by"]["user_id"], self.gestora_ti.id)

    def test_transition_releases_held_lock(self):
        original_status = self.doc.status
        try:
            acquire_document_lock(doc_id=self.doc.id, user=self.admin, db=self.db)
            transition_document(
                doc_id=self.doc.id,
                req=TransitionRequest(target_status="published"),
                user=self.admin,
                db=self.db,
            )
            remaining = self.db.query(DocumentLock).filter_by(document_id=self.doc.id).first()
            self.assertIsNone(remaining)
        finally:
            self.doc.status = original_status
            self.db.commit()


if __name__ == "__main__":
    unittest.main()
