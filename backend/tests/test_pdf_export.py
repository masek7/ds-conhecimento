import unittest
import io
import uuid
from PIL import Image as PILImage
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Image as RLImage, Paragraph
from app.core.database import SessionLocal, Base, engine
from app.seed import seed_database
from app.models.entities import User, Department, Document, DocumentVersion, Media
from app.modules.importer.service import STORAGE_MEDIA_DIR
from app.modules.export.pdf_service import parse_markdown_to_flowables, generate_document_pdf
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

    def test_04_export_pdf_embeds_markdown_images_and_handles_missing_fallback(self):
        """Critério: Imagens /api/media/{id} são incorporadas como Image no PDF e ausentes usam fallback"""
        STORAGE_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
        media_id = str(uuid.uuid4())
        storage_key = f"{media_id}.png"
        img_path = STORAGE_MEDIA_DIR / storage_key

        # Cria imagem PNG larga (1600x900) para validar redimensionamento proporcional A4
        buf = io.BytesIO()
        PILImage.new("RGB", (1600, 900), color=(30, 64, 175)).save(buf, format="PNG")
        img_path.write_bytes(buf.getvalue())

        media_rec = Media(
            id=media_id,
            document_id=self.published_doc.id,
            uploaded_by=self.admin.id,
            original_filename="captura.png",
            storage_key=storage_key,
            mime_type="image/png",
            size_bytes=len(buf.getvalue()),
            sha256="0" * 64,
        )
        self.db.add(media_rec)
        self.db.commit()

        try:
            base_styles = getSampleStyleSheet()
            styles = {"Body": ParagraphStyle("BodyTest", parent=base_styles["Normal"])}
            missing_id = str(uuid.uuid4())
            md = (
                "1. Etapa inicial\n\n"
                f"![Captura de tela](/api/media/{media_id})\n\n"
                f"![Ausente](/api/media/{missing_id})\n"
            )

            flowables = parse_markdown_to_flowables(
                md,
                styles,
                db_session=self.db,
                doc_id=self.published_doc.id,
            )
            images = [f for f in flowables if isinstance(f, RLImage)]
            self.assertEqual(len(images), 1)
            self.assertLessEqual(images[0].drawWidth, A4[0] - 40 * mm + 0.1)
            self.assertLessEqual(images[0].drawHeight, 195 * mm + 0.1)

            paragraphs_text = " ".join(
                getattr(f, "text", "") for f in flowables if isinstance(f, Paragraph)
            )
            self.assertNotIn(f"/api/media/{media_id}", paragraphs_text)
            self.assertIn("Imagem indisponível: Ausente", paragraphs_text)

            fake_version = DocumentVersion(
                id="ver-pdf-img-test",
                document_id=self.published_doc.id,
                version_number=999,
                title_snapshot=self.published_doc.title,
                content_markdown=md,
                created_by=self.admin.id,
            )
            pdf_bytes = generate_document_pdf(
                self.published_doc,
                fake_version,
                self.published_doc.department,
                self.published_doc.category,
                self.db,
            )
            self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
            self.assertGreater(len(pdf_bytes), 2000)
        finally:
            self.db.query(Media).filter_by(id=media_id).delete()
            self.db.commit()
            if img_path.exists():
                img_path.unlink()

if __name__ == "__main__":
    unittest.main()
