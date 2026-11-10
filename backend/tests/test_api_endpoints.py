import unittest
import io
import docx
from fastapi import HTTPException
from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Document
from app.api import (
    list_departments, list_documents, get_document_details, save_document_draft,
    docx_preview, get_navigation_tree, docx_upload, docx_confirm,
    SaveDraftRequest, DocxImportRequest, DocxConfirmRequest
)
from starlette.datastructures import UploadFile


class TestApiEndpoints(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin_user = self.db.query(User).filter_by(username="admin").first()
        self.gestora_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.gestora_rh = self.db.query(User).filter_by(username="fernanda.souza").first()

    def tearDown(self):
        self.db.close()

    def test_01_list_departments(self):
        depts = list_departments(db=self.db, user=self.admin_user)
        self.assertGreaterEqual(len(depts), 4)
        slugs = [d["slug"] for d in depts]
        self.assertIn("ti", slugs)
        self.assertIn("rh", slugs)

    def test_02_list_documents(self):
        docs = list_documents(db=self.db, user=self.admin_user)
        self.assertGreater(len(docs), 0)
        first = docs[0]
        self.assertIn("title", first)
        self.assertIn("status", first)
        self.assertIn("slug", first)

    def test_03_get_document_details(self):
        doc = get_document_details(dept_slug="ti", doc_slug="politica-gestao-senhas", db=self.db, user=self.admin_user)
        self.assertTrue(doc["title"].startswith("POP-TI-001"))
        self.assertIn("current_version", doc)
        self.assertIn("# POP-TI-001", doc["current_version"]["content_markdown"])

    def test_04_concurrency_conflict(self):
        doc = get_document_details(dept_slug="ti", doc_slug="politica-gestao-senhas", db=self.db, user=self.admin_user)
        doc_id = doc["id"]
        current_ver = doc["current_version"]["version_number"]

        outdated_expected = current_ver - 1
        with self.assertRaises(HTTPException) as ctx:
            save_document_draft(
                doc_id=doc_id,
                req=SaveDraftRequest(
                    content_markdown="# Conflito",
                    expected_version=outdated_expected
                ),
                db=self.db,
                user=self.admin_user
            )
        self.assertEqual(ctx.exception.status_code, 409)
        self.assertIn("Conflito de concorrência", ctx.exception.detail)

    def test_05_docx_preview_pipeline(self):
        res = docx_preview(
            req=DocxImportRequest(filename="Manual_Exemplo.docx", content_sample="Amostra Word")
        )
        self.assertIn("markdown", res)
        self.assertGreater(len(res["warnings"]), 0)

    def test_06_navigation_tree_and_permission_filtering(self):
        # Admin vê todos os departamentos
        tree_admin = get_navigation_tree(db=self.db, user=self.admin_user)
        admin_depts = [d["slug"] for d in tree_admin]
        self.assertIn("ti", admin_depts)
        self.assertIn("rh", admin_depts)
        self.assertIn("financeiro", admin_depts)

        # Gestora TI vê apenas TI
        tree_ti = get_navigation_tree(db=self.db, user=self.gestora_ti)
        self.assertEqual([d["slug"] for d in tree_ti], ["ti"])

        # Gestora RH vê apenas RH
        tree_rh = get_navigation_tree(db=self.db, user=self.gestora_rh)
        self.assertEqual([d["slug"] for d in tree_rh], ["rh"])

    def test_07_real_docx_upload_and_confirm(self):
        # 1. Cria DOCX em memória
        d = docx.Document()
        d.add_heading("POP-TI-099: Procedimento de Recuperação de Desastres", level=1)
        d.add_paragraph("Este é um procedimento oficial importado do acervo legado.")
        buf = io.BytesIO()
        d.save(buf)
        buf.seek(0)

        # 2. Upload
        import tempfile
        spool = tempfile.SpooledTemporaryFile()
        spool.write(buf.getvalue())
        spool.seek(0)
        upload_file = UploadFile(filename="procedimento_desastre.docx", file=spool)
        upload_data = docx_upload(file=upload_file)

        self.assertIn("file_token", upload_data)
        self.assertIn("POP-TI-099", upload_data["suggested_title"])

        # 3. Pega departamento TI
        depts = list_departments(db=self.db, user=self.admin_user)
        ti_dept = next(dept for dept in depts if dept["slug"] == "ti")

        # 4. Confirmação
        confirm_payload = DocxConfirmRequest(
            file_token=upload_data["file_token"],
            title=upload_data["suggested_title"],
            slug=upload_data["suggested_slug"],
            department_id=ti_dept["id"],
            category_id=None,
            content_markdown=upload_data["markdown"],
            change_summary="Importação validada de teste"
        )
        confirm_data = docx_confirm(req=confirm_payload, db=self.db, user=self.admin_user)
        self.assertEqual(confirm_data["slug"], upload_data["suggested_slug"])

        # 5. Verifica documento criado
        saved_doc = get_document_details(dept_slug="ti", doc_slug=confirm_data["slug"], db=self.db, user=self.admin_user)
        self.assertEqual(saved_doc["status"], "draft")
        self.assertEqual(saved_doc["current_version"]["version_number"], 1)


if __name__ == "__main__":
    unittest.main()
