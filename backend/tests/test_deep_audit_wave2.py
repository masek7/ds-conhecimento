"""Testes de regressão para as correções da revisão aprofundada (fix/deep-audit-wave2)."""

import io
import uuid
import zipfile
import unittest
from docx import Document as DocxBuilder
from fastapi import HTTPException
from PIL import Image as PILImage
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Image as RLImage, Paragraph, Table
from starlette.datastructures import Headers, UploadFile

from app.api import (
    AddCommentRequest,
    CreateDocumentRequest,
    DocxConfirmRequest,
    SaveDraftRequest,
    TransitionRequest,
    UpdateDocumentClassificationRequest,
    acquire_document_lock,
    add_comment,
    create_document,
    docx_batch_upload,
    docx_confirm,
    get_document_details,
    get_specific_version,
    join_document_edit_queue,
    list_categories,
    list_documents,
    save_document_draft,
    serve_media,
    transition_document,
    update_document_classification,
    upload_document_media,
)
from app.core.config import DEFAULT_INSECURE_SECRETS
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password, verify_password
from app.models.entities import (
    Category,
    Comment,
    Department,
    DepartmentMembership,
    Document,
    DocumentEditQueue,
    DocumentLock,
    DocumentPermission,
    DocumentVersion,
    Media,
    Role,
    User,
    UserRoleAssignment,
)
from app.modules.admin.service import (
    AdminCategoryUpdateRequest,
    AdminUpdateUserRequest,
    generate_audit_csv_export,
    update_category_by_admin,
    update_user_by_admin,
)
from app.modules.export.pdf_service import (
    _resolve_media_image_path,
    generate_document_pdf,
    parse_markdown_to_flowables,
)
from app.modules.importer.service import STORAGE_MEDIA_DIR, convert_html_to_markdown
from app.modules.permissions.service import check_document_access
from app.modules.search.service import extract_context_snippet
from app.seed import seed_database


def _make_real_png_bytes() -> bytes:
    buf = io.BytesIO()
    PILImage.new("RGB", (4, 4), color=(20, 40, 80)).save(buf, format="PNG")
    return buf.getvalue()


class TestDeepAuditWave2(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.editor_ti = self.db.query(User).filter_by(username="lucas.mendes").first()
        self.gestora_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.leitor = self.db.query(User).filter_by(username="joao.santos").first()
        self.dept_ti = self.db.query(Department).filter_by(slug="ti").first()
        self.dept_rh = self.db.query(Department).filter_by(slug="rh").first()
        self.published_doc = self.db.query(Document).filter_by(slug="politica-gestao-senhas").first()

        self._created_doc_ids: list[str] = []
        self._created_user_ids: list[str] = []
        self._created_perm_ids: list[str] = []
        self._created_cat_ids: list[str] = []
        self._created_files: list = []

    def tearDown(self):
        self.db.rollback()
        for f in self._created_files:
            try:
                f.unlink(missing_ok=True)
            except Exception:
                pass
        for pid in self._created_perm_ids:
            self.db.query(DocumentPermission).filter_by(id=pid).delete()
        for doc_id in self._created_doc_ids:
            self.db.query(DocumentEditQueue).filter_by(document_id=doc_id).delete()
            self.db.query(DocumentLock).filter_by(document_id=doc_id).delete()
            self.db.query(Comment).filter_by(document_id=doc_id).delete()
            for media in self.db.query(Media).filter_by(document_id=doc_id).all():
                (STORAGE_MEDIA_DIR / media.storage_key).unlink(missing_ok=True)
            self.db.query(Media).filter_by(document_id=doc_id).delete()
            self.db.query(Document).filter_by(id=doc_id).delete()
        for cid in self._created_cat_ids:
            self.db.query(Category).filter_by(id=cid).delete()
        for uid in self._created_user_ids:
            self.db.query(UserRoleAssignment).filter_by(user_id=uid).delete()
            self.db.query(DepartmentMembership).filter_by(user_id=uid).delete()
            self.db.query(User).filter_by(id=uid).delete()
        self.db.commit()
        self.db.close()

    def test_01_docx_confirm_rejects_path_traversal_file_token(self):
        with self.assertRaises(HTTPException) as ctx:
            docx_confirm(
                req=DocxConfirmRequest(
                    file_token="../originals/secret",
                    title="Tentativa Traversal",
                    slug="tentativa-traversal",
                    department_id=self.dept_ti.id,
                    content_markdown="# Teste",
                ),
                user=self.admin,
                db=self.db,
            )
        self.assertEqual(ctx.exception.status_code, 400)

    def test_02_document_permission_filters_by_permission_key_and_supports_dept_leitor(self):
        # Conceder apenas doc.view em rascunho não deve conceder edit/delete
        draft_doc = Document(
            id=str(uuid.uuid4()),
            title="Rascunho ACL Granular",
            slug=f"rascunho-acl-{uuid.uuid4().hex[:8]}",
            department_id=self.dept_ti.id,
            owner_user_id=self.admin.id,
            status="draft",
        )
        self.db.add(draft_doc)
        self.db.flush()
        self._created_doc_ids.append(draft_doc.id)

        perm = DocumentPermission(
            id=str(uuid.uuid4()),
            document_id=draft_doc.id,
            user_id=self.leitor.id,
            permission_key="doc.view",
            effect="allow",
            created_by=self.admin.id,
        )
        self.db.add(perm)
        self.db.commit()
        self._created_perm_ids.append(perm.id)

        self.assertTrue(check_document_access(self.leitor, draft_doc, "view", self.db))
        self.assertFalse(check_document_access(self.leitor, draft_doc, "edit", self.db))
        self.assertFalse(check_document_access(self.leitor, draft_doc, "delete", self.db))

        # Papel departamental "Leitor" (sem papel global) deve permitir ver publicado do dept
        leitor_role = self.db.query(Role).filter_by(name="Leitor").first()
        uid = str(uuid.uuid4())
        dept_leitor = User(
            id=uid,
            username=f"dept.leitor.{uid[:8]}",
            email=f"dl.{uid[:8]}@example.com",
            password_hash=hash_password("Teste123!"),
            display_name="Leitor Departamental TI",
            is_active=True,
        )
        self.db.add(dept_leitor)
        self.db.add(DepartmentMembership(user_id=uid, department_id=self.dept_ti.id))
        self.db.add(UserRoleAssignment(user_id=uid, role_id=leitor_role.id, department_id=self.dept_ti.id))
        self.db.commit()
        self._created_user_ids.append(uid)

        self.assertTrue(check_document_access(dept_leitor, self.published_doc, "view", self.db))
        self.assertFalse(check_document_access(dept_leitor, self.published_doc, "edit", self.db))

    def test_03_media_upload_blocks_svg_xss_spoofing_and_pdf_blocks_cross_doc_media(self):
        # 1. Spoofing SVG dentro de .png com Content-Type image/svg+xml é rejeitado (400)
        svg_payload = b"<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>"
        bad_upload = UploadFile(
            file=io.BytesIO(svg_payload),
            filename="xss.png",
            headers=Headers({"content-type": "image/svg+xml"}),
        )
        with self.assertRaises(HTTPException) as ctx:
            upload_document_media(doc_id=self.published_doc.id, file=bad_upload, user=self.admin, db=self.db)
        self.assertEqual(ctx.exception.status_code, 400)

        # 2. Upload legítimo de PNG mesmo com content-type forjado grava image/png estrito
        good_upload = UploadFile(
            file=io.BytesIO(_make_real_png_bytes()),
            filename="valido.png",
            headers=Headers({"content-type": "image/svg+xml"}),
        )
        uploaded = upload_document_media(doc_id=self.published_doc.id, file=good_upload, user=self.admin, db=self.db)
        self.assertEqual(uploaded["mime_type"], "image/png")
        token = uploaded["url"].rsplit("/", 1)[-1]
        saved_path = STORAGE_MEDIA_DIR / f"{token}.png"
        self._created_files.append(saved_path)

        # 3. PDF de OUTRO documento não consegue resolver a imagem (evita exfiltração cross-doc)
        other_doc_id = str(uuid.uuid4())
        self.assertIsNone(_resolve_media_image_path(f"/api/media/{token}", self.db, doc_id=other_doc_id))
        self.assertIsNotNone(_resolve_media_image_path(f"/api/media/{token}", self.db, doc_id=self.published_doc.id))

        # 4. Prefixo de 1 caractere não faz vazamento via LIKE/glob em serve_media
        with self.assertRaises(HTTPException) as prefix_ctx:
            serve_media(media_id=token[0], user=self.leitor, db=self.db)
        self.assertEqual(prefix_ctx.exception.status_code, 404)

        self.db.query(Media).filter_by(id=uploaded["id"]).delete()
        self.db.commit()

    def test_04_search_snippet_escapes_html_and_csv_has_single_bom_and_formula_neutralization(self):
        snippet = extract_context_snippet("<img src=x onerror=alert(1)> procedimento fiscal", "fiscal")
        self.assertNotIn("<img", snippet)
        self.assertIn("&lt;img", snippet)
        self.assertIn("<mark>fiscal</mark>", snippet)

        csv_resp = generate_audit_csv_export(self.db)
        csv_bytes = csv_resp.body
        self.assertTrue(csv_bytes.startswith(b"\xef\xbb\xbf"))
        self.assertFalse(csv_bytes.startswith(b"\xef\xbb\xbf\xef\xbb\xbf"))

    def test_05_lock_queue_order_and_unpublished_version_hidden_from_leitor(self):
        doc = Document(
            id=str(uuid.uuid4()),
            title="Manual Lock & Versão",
            slug=f"manual-lock-ver-{uuid.uuid4().hex[:8]}",
            department_id=self.dept_ti.id,
            owner_user_id=self.admin.id,
            status="published",
        )
        self.db.add(doc)
        self.db.flush()
        self._created_doc_ids.append(doc.id)

        v1 = DocumentVersion(
            id=str(uuid.uuid4()),
            document_id=doc.id,
            version_number=1,
            title_snapshot=doc.title,
            content_markdown="Versão publicada v1",
            change_summary="v1",
            created_by=self.admin.id,
        )
        self.db.add(v1)
        self.db.flush()
        doc.published_version_id = v1.id
        self.db.commit()

        # Admin adquire lock, gestora entra na fila; se admin solta lock, editor_ti não pode furar fila
        acquire_document_lock(doc_id=doc.id, user=self.admin, db=self.db)
        join_document_edit_queue(doc_id=doc.id, user=self.gestora_ti, db=self.db)
        self.db.query(DocumentLock).filter_by(document_id=doc.id).delete()
        self.db.commit()

        with self.assertRaises(HTTPException) as queue_ctx:
            acquire_document_lock(doc_id=doc.id, user=self.editor_ti, db=self.db)
        self.assertEqual(queue_ctx.exception.status_code, 423)

        # Gestora (1ª da fila) adquire normalmente
        lock_payload = acquire_document_lock(doc_id=doc.id, user=self.gestora_ti, db=self.db)
        self.assertTrue(lock_payload["held_by_me"])

        # Salva v2 em rascunho sem alterar título publicado
        save_document_draft(
            doc_id=doc.id,
            req=SaveDraftRequest(title="Título Secreto Rascunho", content_markdown="Segredo v2", expected_version=1),
            user=self.gestora_ti,
            db=self.db,
        )
        self.db.refresh(doc)
        self.assertEqual(doc.title, "Manual Lock & Versão")

        # Leitor não vê v2 em get_document_details nem em get_specific_version
        details = get_document_details(dept_slug="ti", doc_slug=doc.slug, user=self.leitor, db=self.db)
        self.assertEqual([v["version_number"] for v in details["versions"]], [1])
        with self.assertRaises(HTTPException) as ver_ctx:
            get_specific_version(doc_id=doc.id, version_number=2, user=self.leitor, db=self.db)
        self.assertEqual(ver_ctx.exception.status_code, 403)

    def test_06_pdf_code_blocks_ordered_lists_and_docx_html_parser(self):
        md = (
            "# Manual Técnico\n\n"
            "#### Subtítulo Nível 4\n\n"
            "Texto com P&D; e A | B | C normal.\n\n"
            "```bash\n"
            "# não é heading\n"
            "echo 'a < b & c > d'\n"
            "```\n\n"
            "7. Primeiro passo\n"
            "8. Segundo passo\n\n"
            "![Imagem P&D <v1>](/api/media/inexistente-id)\n"
        )

        class DummyDoc:
            id = "dummy-wave2"
            title = "Manual Técnico"
            slug = "manual-tecnico"
            status = "published"
            updated_at = None

        class DummyVer:
            version_number = 1
            content_markdown = md

        pdf_bytes = generate_document_pdf(DummyDoc(), DummyVer(), self.dept_ti, None, self.db)
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        self.assertGreater(len(pdf_bytes), 1000)

        # DOCX HTMLParser preserva entidades, listas ordenadas e hyperlinks
        html_src = (
            "<h1>Manual P&amp;D</h1>"
            "<p>Veja o <a href='https://intranet.corp/pop'>guia oficial</a>.</p>"
            "<ol><li>Passo um</li><li>Passo dois</li></ol>"
        )
        converted = convert_html_to_markdown(html_src)
        self.assertIn("# Manual P&D", converted)
        self.assertIn("[guia oficial](https://intranet.corp/pop)", converted)
        self.assertIn("1. Passo um", converted)
        self.assertIn("2. Passo dois", converted)

    def test_07_admin_guards_category_global_and_security_helpers(self):
        # Segredo do .env.example bloqueado em produção
        self.assertIn("troque-por-uma-chave-secreta-forte-em-producao", DEFAULT_INSECURE_SECRETS)
        # Hash corrompido não levanta 500
        self.assertFalse(verify_password("senha", "hash-invalido-corrompido"))
        # Admin não pode desativar a si mesmo via update_user_by_admin
        with self.assertRaises(HTTPException) as self_ctx:
            update_user_by_admin(
                user_id=self.admin.id,
                req=AdminUpdateUserRequest(is_active=False),
                current_user=self.admin,
                db=self.db,
            )
        self.assertEqual(self_ctx.exception.status_code, 400)
        # Categoria pode ser promovida para Global passando department_id=None
        cat = Category(
            id=str(uuid.uuid4()),
            name="Temp Cat Wave2",
            slug=f"temp-cat-w2-{uuid.uuid4().hex[:6]}",
            department_id=self.dept_ti.id,
        )
        self.db.add(cat)
        self.db.commit()
        self._created_cat_ids.append(cat.id)

        updated = update_category_by_admin(
            cat_id=cat.id,
            req=AdminCategoryUpdateRequest(department_id=None),
            current_user=self.admin,
            db=self.db,
        )
        self.assertIsNone(updated["department_id"])
        # Filtros inexistentes retornam [] em list_categories e list_documents
        self.assertEqual(list_categories(dept_slug="nao-existe", user=self.admin, db=self.db), [])
        self.assertEqual(list_documents(dept="nao-existe", user=self.admin, db=self.db), [])


if __name__ == "__main__":
    unittest.main()
