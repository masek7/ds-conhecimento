import unittest
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException

from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import (
    User,
    Department,
    Document,
    DocumentVersion,
    DocumentLock,
    DocumentViewer,
    AuditLog,
)
from app.api import (
    batch_delete_documents,
    BatchDeleteDocumentsRequest,
    register_document_presence,
    remove_document_presence,
    acquire_document_lock,
    release_document_lock,
)


class TestDeleteDocuments(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.leitor = self.db.query(User).filter_by(username="lucas.almeida").first()
        if not self.leitor:
            self.leitor = self.db.query(User).filter(User.username != "admin").first()
        self.dept_ti = self.db.query(Department).filter_by(slug="ti").first()

    def tearDown(self):
        self.db.close()

    def _create_temp_doc(self, slug: str, title: str) -> Document:
        doc = Document(
            title=title,
            slug=slug,
            department_id=self.dept_ti.id,
            owner_user_id=self.admin.id,
            status="draft",
        )
        self.db.add(doc)
        self.db.flush()
        ver = DocumentVersion(
            document_id=doc.id,
            version_number=1,
            title_snapshot=title,
            content_markdown=f"# {title}\n\nConteúdo de teste.",
            created_by=self.admin.id,
        )
        self.db.add(ver)
        self.db.flush()
        doc.published_version_id = ver.id
        self.db.commit()
        self.db.refresh(doc)
        return doc

    def test_delete_blocked_when_edited_or_viewed_by_other_user(self):
        doc = self._create_temp_doc("temp-doc-lock-view-test", "Manual Temporário Teste")
        try:
            # 1. Bloqueado quando há lock ativo de edição
            acquire_document_lock(doc_id=doc.id, user=self.admin, db=self.db)
            with self.assertRaises(HTTPException) as ctx_lock:
                batch_delete_documents(
                    req=BatchDeleteDocumentsRequest(document_ids=[doc.id]),
                    user=self.admin,
                    db=self.db,
                )
            self.assertEqual(ctx_lock.exception.status_code, 423)
            release_document_lock(doc_id=doc.id, user=self.admin, db=self.db)

            # 2. Bloqueado quando outro usuário está visualizando (presence ativo)
            other_user = self.db.query(User).filter_by(username="mariana.costa").first()
            register_document_presence(doc_id=doc.id, user=other_user, db=self.db)
            with self.assertRaises(HTTPException) as ctx_view:
                batch_delete_documents(
                    req=BatchDeleteDocumentsRequest(document_ids=[doc.id]),
                    user=self.admin,
                    db=self.db,
                )
            self.assertEqual(ctx_view.exception.status_code, 423)
            remove_document_presence(doc_id=doc.id, user=other_user, db=self.db)

            # 3. Permitido quando ninguém está editando nem visualizando
            res = batch_delete_documents(
                req=BatchDeleteDocumentsRequest(document_ids=[doc.id]),
                user=self.admin,
                db=self.db,
            )
            self.assertEqual(res["deleted_count"], 1)
            self.assertIsNone(self.db.query(Document).filter_by(id=doc.id).first())
            audit = self.db.query(AuditLog).filter_by(action="DOCUMENT_DELETE", target_id=doc.id).first()
            self.assertIsNotNone(audit)
        finally:
            self.db.query(DocumentViewer).filter_by(document_id=doc.id).delete()
            self.db.query(DocumentLock).filter_by(document_id=doc.id).delete()
            existing = self.db.query(Document).filter_by(id=doc.id).first()
            if existing:
                existing.published_version_id = None
                self.db.flush()
                self.db.query(DocumentVersion).filter_by(document_id=doc.id).delete()
                self.db.delete(existing)
            self.db.commit()

    def test_non_authorized_user_cannot_delete_document(self):
        doc = self._create_temp_doc("temp-doc-rbac-delete-test", "Manual RBAC Exclusão")
        try:
            # Cria presença expirada para validar limpeza automática sem bloquear
            self.db.add(
                DocumentViewer(
                    document_id=doc.id,
                    user_id=self.admin.id,
                    expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),
                )
            )
            self.db.commit()

            # Usuário sem papel de Admin/Gestor (ex: leitor de outro setor) recebe 403
            editor_or_reader = self.db.query(User).filter_by(username="fernanda.souza").first()
            with self.assertRaises(HTTPException) as ctx:
                batch_delete_documents(
                    req=BatchDeleteDocumentsRequest(document_ids=[doc.id]),
                    user=editor_or_reader,
                    db=self.db,
                )
            self.assertEqual(ctx.exception.status_code, 403)
        finally:
            batch_delete_documents(
                req=BatchDeleteDocumentsRequest(document_ids=[doc.id]),
                user=self.admin,
                db=self.db,
            )


if __name__ == "__main__":
    unittest.main()
