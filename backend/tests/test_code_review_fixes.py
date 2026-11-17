"""Testes de regressão para as correções da revisão geral de código (fix/general-code-review)."""

import io
import uuid
import unittest
from docx import Document as DocxBuilder
from fastapi import HTTPException
from fastapi.responses import FileResponse
from PIL import Image as PILImage
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from starlette.datastructures import UploadFile

from app.api import (
    CreateDocumentRequest,
    create_document,
    docx_batch_upload,
    get_navigation_tree,
    resolve_comment,
    serve_media,
)
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.entities import (
    Category,
    Comment,
    Department,
    DepartmentMembership,
    Document,
    DocumentDraft,
    DocumentVersion,
    Media,
    Role,
    User,
    UserRoleAssignment,
)
from app.modules.export.pdf_service import (
    generate_document_pdf,
    parse_markdown_to_flowables,
)
from app.modules.importer.service import STORAGE_MEDIA_DIR
from app.modules.permissions.service import check_document_access
from app.modules.search.service import search_documents
from app.seed import seed_database


def _make_docx_with_image_bytes(title: str, body: str) -> bytes:
    doc = DocxBuilder()
    doc.add_heading(title, level=1)
    doc.add_paragraph(body)

    img_buf = io.BytesIO()
    PILImage.new("RGB", (20, 20), color=(15, 23, 42)).save(img_buf, format="PNG")
    img_buf.seek(0)
    doc.add_picture(img_buf)

    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


class TestCodeReviewFixes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.editor_ti = self.db.query(User).filter_by(username="lucas.mendes").first()
        self.leitor = self.db.query(User).filter_by(username="joao.santos").first()
        self.dept_ti = self.db.query(Department).filter_by(slug="ti").first()
        self.dept_rh = self.db.query(Department).filter_by(slug="rh").first()
        self.cat_global = self.db.query(Category).filter_by(slug="politicas-corporativas").first()
        self.cat_rh = self.db.query(Category).filter_by(slug="onboarding").first()
        self.published_doc = self.db.query(Document).filter_by(status="published").first()

        self._created_doc_ids: list[str] = []
        self._created_media_files: list = []
        self._created_comment_ids: list[str] = []
        self._created_draft_ids: list[str] = []
        self._created_user_ids: list[str] = []

    def tearDown(self):
        for path in self._created_media_files:
            try:
                path.unlink(missing_ok=True)
            except Exception:
                pass
        for cid in self._created_comment_ids:
            self.db.query(Comment).filter_by(id=cid).delete()
        for did in self._created_draft_ids:
            self.db.query(DocumentDraft).filter_by(id=did).delete()
        for doc_id in self._created_doc_ids:
            for media in self.db.query(Media).filter_by(document_id=doc_id).all():
                (STORAGE_MEDIA_DIR / media.storage_key).unlink(missing_ok=True)
            self.db.query(Media).filter_by(document_id=doc_id).delete()
            self.db.query(Document).filter_by(id=doc_id).delete()
        for uid in self._created_user_ids:
            self.db.query(UserRoleAssignment).filter_by(user_id=uid).delete()
            self.db.query(DepartmentMembership).filter_by(user_id=uid).delete()
            self.db.query(User).filter_by(id=uid).delete()
        self.db.commit()
        self.db.close()

    def test_01_serve_media_allows_editor_and_leitor_on_published_blocks_wildcards_and_draft_for_leitor(self):
        pub_token = f"crpub{uuid.uuid4().hex[:12]}"
        pub_file = STORAGE_MEDIA_DIR / f"{pub_token}.png"
        pub_file.write_bytes(b"\x89PNG\r\n\x1a\n")
        self._created_media_files.append(pub_file)

        pub_media = Media(
            id=pub_token,
            document_id=self.published_doc.id,
            uploaded_by=self.admin.id,
            original_filename=f"{pub_token}.png",
            storage_key=f"{pub_token}.png",
            mime_type="image/png",
            size_bytes=8,
            sha256="a" * 64,
        )
        self.db.add(pub_media)

        draft_doc = Document(
            id=str(uuid.uuid4()),
            title="Rascunho Mídia Restrita",
            slug=f"rascunho-midia-{uuid.uuid4().hex[:8]}",
            department_id=self.dept_ti.id,
            owner_user_id=self.admin.id,
            status="draft",
        )
        self.db.add(draft_doc)
        self.db.flush()
        self._created_doc_ids.append(draft_doc.id)

        draft_token = f"crdraft{uuid.uuid4().hex[:12]}"
        draft_file = STORAGE_MEDIA_DIR / f"{draft_token}.png"
        draft_file.write_bytes(b"\x89PNG\r\n\x1a\n")
        self._created_media_files.append(draft_file)

        draft_media = Media(
            id=draft_token,
            document_id=draft_doc.id,
            uploaded_by=self.admin.id,
            original_filename=f"{draft_token}.png",
            storage_key=f"{draft_token}.png",
            mime_type="image/png",
            size_bytes=8,
            sha256="b" * 64,
        )
        self.db.add(draft_media)
        self.db.commit()

        # Editor e Leitor acessam mídia de documento publicado (200)
        res_editor = serve_media(media_id=pub_token, user=self.editor_ti, db=self.db)
        self.assertIsInstance(res_editor, FileResponse)
        self.assertEqual(res_editor.status_code, 200)

        res_leitor = serve_media(media_id=pub_token, user=self.leitor, db=self.db)
        self.assertIsInstance(res_leitor, FileResponse)
        self.assertEqual(res_leitor.status_code, 200)

        # Wildcard '*' é rejeitado com 400
        with self.assertRaises(HTTPException) as wildcard_ctx:
            serve_media(media_id="*", user=self.admin, db=self.db)
        self.assertEqual(wildcard_ctx.exception.status_code, 400)

        # Leitor recebe 403 ao tentar acessar mídia de rascunho
        with self.assertRaises(HTTPException) as draft_ctx:
            serve_media(media_id=draft_token, user=self.leitor, db=self.db)
        self.assertEqual(draft_ctx.exception.status_code, 403)

    def test_02_create_document_enforces_rbac_and_category_compatibility(self):
        # Leitor tentando criar -> 403
        with self.assertRaises(HTTPException) as leitor_ctx:
            create_document(
                req=CreateDocumentRequest(
                    title="Tentativa Leitor",
                    slug=f"tentativa-leitor-{uuid.uuid4().hex[:8]}",
                    department_id=self.dept_ti.id,
                    content_markdown="# Teste",
                ),
                user=self.leitor,
                db=self.db,
            )
        self.assertEqual(leitor_ctx.exception.status_code, 403)

        # Editor TI tentando criar em TI usando categoria de RH -> 400
        with self.assertRaises(HTTPException) as cat_ctx:
            create_document(
                req=CreateDocumentRequest(
                    title="Categoria Incompatível",
                    slug=f"cat-incompativel-{uuid.uuid4().hex[:8]}",
                    department_id=self.dept_ti.id,
                    category_id=self.cat_rh.id,
                    content_markdown="# Teste",
                ),
                user=self.editor_ti,
                db=self.db,
            )
        self.assertEqual(cat_ctx.exception.status_code, 400)

    def test_03_resolve_comment_requires_author_or_editor_and_sets_resolved_at(self):
        comment = Comment(
            id=str(uuid.uuid4()),
            document_id=self.published_doc.id,
            author_id=self.admin.id,
            body="Comentário de revisão.",
            is_resolved=False,
        )
        self.db.add(comment)
        self.db.commit()
        self._created_comment_ids.append(comment.id)

        # Outro Leitor (não autor e sem permissão edit) recebe 403
        with self.assertRaises(HTTPException) as ctx:
            resolve_comment(comment_id=comment.id, user=self.leitor, db=self.db)
        self.assertEqual(ctx.exception.status_code, 403)

        # Editor TI (com acesso edit) ou Admin resolve e preenche resolved_at
        res = resolve_comment(comment_id=comment.id, user=self.admin, db=self.db)
        self.assertTrue(res["is_resolved"])
        self.db.refresh(comment)
        self.assertIsNotNone(comment.resolved_at)

        # Reabrir limpa resolved_at
        res_reopen = resolve_comment(comment_id=comment.id, user=self.admin, db=self.db)
        self.assertFalse(res_reopen["is_resolved"])
        self.db.refresh(comment)
        self.assertIsNone(comment.resolved_at)

    def test_04_batch_upload_accepts_global_category_and_registers_extracted_images(self):
        docx_bytes = _make_docx_with_image_bytes(
            f"Manual Lote Global {uuid.uuid4().hex[:6]}",
            "Texto com imagem embutida.",
        )
        upload = UploadFile(file=io.BytesIO(docx_bytes), filename="manual-global.docx")

        payload = docx_batch_upload(
            department_id=self.dept_ti.id,
            category_id=self.cat_global.id,
            files=[upload],
            user=self.admin,
            db=self.db,
        )
        self.assertEqual(payload["imported_count"], 1)
        doc_id = payload["items"][0]["document_id"]
        self._created_doc_ids.append(doc_id)

        doc = self.db.query(Document).filter_by(id=doc_id).first()
        self.assertIsNotNone(doc)
        self.assertEqual(doc.category_id, self.cat_global.id)

        # Verifica registro do .docx + imagem extraída na tabela Media
        media_rows = self.db.query(Media).filter_by(document_id=doc_id).all()
        self.assertGreaterEqual(len(media_rows), 2)
        self.assertTrue(any(m.mime_type.startswith("image/") for m in media_rows))

    def test_05_pdf_handles_xml_special_chars_and_deduplicates_leading_title(self):
        title = "Importação XML & NFE <Teste>"
        md = (
            f"# {title}\n\n"
            "## Seção P&D <Alfa & Ômega>\n\n"
            "Texto com `a < b & c > d` e **P&D > 100%** e [Link R&D](https://example.com?a=1&b=2).\n\n"
            "> Nota P&D: A < B & C > D\n\n"
            "| Campo & Valor | Regra |\n"
            "|---|---|\n"
            "| XML & NFE | A < B > C |\n"
        )

        class DummyDoc:
            id = "dummy-doc"
            slug = "importacao-xml-nfe"
            status = "published"
            updated_at = None

        DummyDoc.title = title

        class DummyVer:
            version_number = 3
            content_markdown = md

        # Não deve quebrar com caracteres XML reservados
        pdf_bytes = generate_document_pdf(DummyDoc(), DummyVer(), self.dept_ti, self.cat_global, self.db)
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        self.assertGreater(len(pdf_bytes), 1000)

        # Não deve duplicar o H1 inicial quando igual ao doc.title
        base_styles = getSampleStyleSheet()
        styles = {
            "DocHeading1": ParagraphStyle("H1", parent=base_styles["Normal"], fontSize=14),
            "DocHeading2": ParagraphStyle("H2", parent=base_styles["Normal"], fontSize=11.5),
            "DocHeading3": ParagraphStyle("H3", parent=base_styles["Normal"], fontSize=10),
            "Body": ParagraphStyle("Body", parent=base_styles["Normal"], fontSize=9.5),
            "CalloutText": ParagraphStyle("Callout", parent=base_styles["Normal"], fontSize=9, textColor=colors.black),
            "TableHeader": ParagraphStyle("TH", parent=base_styles["Normal"], fontSize=8.5),
            "TableCell": ParagraphStyle("TC", parent=base_styles["Normal"], fontSize=8.5),
        }
        flowables = parse_markdown_to_flowables(md, styles, skip_initial_title=title)
        h1_texts = [
            f.text for f in flowables if getattr(getattr(f, "style", None), "name", None) == "H1"
        ]
        self.assertEqual(h1_texts, [])

    def test_06_global_editor_rbac_search_draft_and_uncategorized_nav_version(self):
        # Cria usuário com papel global Editor vinculado apenas ao dept TI
        editor_role = self.db.query(Role).filter_by(name="Editor").first()
        uid = str(uuid.uuid4())
        global_editor = User(
            id=uid,
            username=f"global.editor.{uid[:8]}",
            email=f"ge.{uid[:8]}@example.com",
            password_hash=hash_password("Teste123!"),
            display_name="Global Editor",
            is_active=True,
        )
        self.db.add(global_editor)
        self.db.add(DepartmentMembership(user_id=uid, department_id=self.dept_ti.id))
        self.db.add(UserRoleAssignment(user_id=uid, role_id=editor_role.id, department_id=None))
        self._created_user_ids.append(uid)

        rh_pub_doc = Document(
            id=str(uuid.uuid4()),
            title="Norma RH Publicada",
            slug=f"norma-rh-pub-{uid[:8]}",
            department_id=self.dept_rh.id,
            owner_user_id=self.admin.id,
            status="published",
        )
        self.db.add(rh_pub_doc)
        self._created_doc_ids.append(rh_pub_doc.id)

        # Documento sem categoria com versão publicada v2 (para testar navigation tree)
        uncat_doc = Document(
            id=str(uuid.uuid4()),
            title="Manual Sem Categoria v2",
            slug=f"manual-sem-cat-{uid[:8]}",
            department_id=self.dept_ti.id,
            category_id=None,
            owner_user_id=self.admin.id,
            status="published",
        )
        self.db.add(uncat_doc)
        self.db.flush()
        self._created_doc_ids.append(uncat_doc.id)

        v2 = DocumentVersion(
            id=str(uuid.uuid4()),
            document_id=uncat_doc.id,
            version_number=2,
            title_snapshot=uncat_doc.title,
            content_markdown="Conteúdo v2",
            change_summary="v2",
            created_by=self.admin.id,
        )
        self.db.add(v2)
        self.db.flush()
        uncat_doc.published_version_id = v2.id

        # Rascunho isolado (DocumentDraft) vinculado a uncat_doc publicado
        draft = DocumentDraft(
            id=str(uuid.uuid4()),
            document_id=uncat_doc.id,
            author_user_id=self.admin.id,
            base_version_id=v2.id,
            base_version_number=2,
            title="Manual Sem Categoria v2",
            content_markdown="Conteúdo em rascunho isolado",
            status="draft",
        )
        self.db.add(draft)
        self._created_draft_ids.append(draft.id)
        self.db.commit()

        # Global Editor tem acesso editorial no seu dept (TI) e view em publicado fora (RH)
        self.assertTrue(check_document_access(global_editor, uncat_doc, "edit", self.db))
        self.assertTrue(check_document_access(global_editor, rh_pub_doc, "view", self.db))
        self.assertFalse(check_document_access(global_editor, rh_pub_doc, "edit", self.db))

        # Navigation tree reflete v2 no nó uncategorized
        tree = get_navigation_tree(user=self.admin, db=self.db)
        ti_node = next(d for d in tree if d["slug"] == "ti")
        uncat_cat = next(c for c in ti_node["categories"] if c["id"] == "uncategorized")
        found_doc = next(d for d in uncat_cat["documents"] if d["id"] == uncat_doc.id)
        self.assertEqual(found_doc["version"], "v2")

        # Search com status="draft" inclui documento publicado que possui DocumentDraft do usuário
        search_res = search_documents(query_str="Sem Categoria", status="draft", user=self.admin, db=self.db)
        self.assertIn(uncat_doc.id, [r["id"] for r in search_res["results"]])


if __name__ == "__main__":
    unittest.main()
