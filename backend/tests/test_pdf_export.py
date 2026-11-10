import unittest
import io
from app.core.database import SessionLocal, Base, engine
from app.seed import seed_database
from app.models.entities import User, Department, Document
from app.api import export_document_pdf
from fastapi import HTTPException
from fastapi.responses import Response

class TestPdfExport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.gestora_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.gestora_rh = self.db.query(User).filter_by(username="fernanda.souza").first()
        self.leitor = self.db.query(User).filter_by(username="joao.santos").first()
        self.published_doc = self.db.query(Document).filter_by(status="published").first()

    def tearDown(self):
        self.db.close()

    def test_01_export_published_doc_success(self):
        """Critério: Usuário com acesso pode exportar documento publicado em PDF"""
        dept_slug = self.published_doc.department.slug
        doc_slug = self.published_doc.slug

        response = export_document_pdf(
            dept_slug=dept_slug,
            doc_slug=doc_slug,
            user=self.admin,
            db=self.db
        )

        self.assertIsInstance(response, Response)
        self.assertEqual(response.media_type, "application/pdf")
        self.assertTrue(response.body.startswith(b"%PDF-"))
        self.assertGreater(len(response.body), 1000)

        # Header de download anexado
        disposition = response.headers.get("content-disposition", "")
        self.assertIn("attachment", disposition)
        self.assertIn(f"{doc_slug}", disposition)

    def test_02_export_unauthorized_draft_returns_403(self):
        """Critério: Leitor geral tentando exportar rascunho de departamento restrito recebe 403"""
        draft_doc = self.db.query(Document).filter_by(status="draft").first()
        if not draft_doc:
            # Cria rascunho temporário
            ti_dept = self.db.query(Department).filter_by(slug="ti").first()
            draft_doc = Document(
                title="Rascunho Secreto",
                slug="rascunho-secreto",
                department_id=ti_dept.id,
                status="draft",
                owner_user_id=self.admin.id
            )
            self.db.add(draft_doc)
            self.db.commit()

        with self.assertRaises(HTTPException) as cm:
            export_document_pdf(
                dept_slug=draft_doc.department.slug,
                doc_slug=draft_doc.slug,
                user=self.leitor,
                db=self.db
            )
        self.assertEqual(cm.exception.status_code, 403)

    def test_03_export_nonexistent_doc_returns_404(self):
        """Critério: Tentar exportar documento inexistente retorna 404"""
        with self.assertRaises(HTTPException) as cm:
            export_document_pdf(
                dept_slug="ti",
                doc_slug="documento-fantasma-inexistente",
                user=self.admin,
                db=self.db
            )
        self.assertEqual(cm.exception.status_code, 404)

if __name__ == "__main__":
    unittest.main()
