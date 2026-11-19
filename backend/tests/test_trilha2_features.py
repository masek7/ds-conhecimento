import io
import unittest
from pathlib import Path
from fastapi import HTTPException
from starlette.datastructures import UploadFile, Headers

from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Document, Department, Category, Comment, Media
from app.modules.importer.service import STORAGE_MEDIA_DIR
from app.modules.admin.service import (
    AdminDepartmentCreateRequest,
    AdminDepartmentUpdateRequest,
    AdminCategoryCreateRequest,
    AdminCategoryUpdateRequest,
)
from app.api import (
    upload_document_media,
    serve_media,
    admin_list_departments,
    admin_create_department,
    admin_update_department,
    admin_list_categories,
    admin_create_category,
    admin_update_category,
    admin_delete_category,
    add_comment,
    get_document_details,
    save_document_draft,
    AddCommentRequest,
    SaveDraftRequest,
)


class TestTrilha2Features(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.gestora_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.doc = self.db.query(Document).filter_by(slug="politica-gestao-senhas").first()
        self.created_media_paths: list[Path] = []

    def tearDown(self):
        for p in self.created_media_paths:
            if p.exists():
                p.unlink(missing_ok=True)
        self.db.close()

    def test_upload_document_media_image_and_validation(self):
        from PIL import Image as PILImage
        png_buf = io.BytesIO()
        PILImage.new("RGB", (2, 2), color=(15, 23, 42)).save(png_buf, format="PNG")
        png_bytes = png_buf.getvalue()
        upload = UploadFile(
            file=io.BytesIO(png_bytes),
            filename="fluxo-senhas.png",
            headers=Headers({"content-type": "image/png"}),
        )
        res = upload_document_media(doc_id=self.doc.id, file=upload, user=self.admin, db=self.db)
        self.assertTrue(res["is_image"])
        self.assertTrue(res["url"].startswith("/api/media/"))
        token = res["url"].rsplit("/", 1)[-1]
        saved_file = STORAGE_MEDIA_DIR / f"{token}.png"
        self.created_media_paths.append(saved_file)
        self.assertTrue(saved_file.exists())

        # Serve media works for authorized user
        served = serve_media(media_id=token, user=self.admin, db=self.db)
        self.assertEqual(Path(served.path).name, f"{token}.png")

        # Cleanup DB media row
        self.db.query(Media).filter_by(id=res["id"]).delete()
        self.db.commit()

        # Invalid extension rejected with 400
        bad_upload = UploadFile(
            file=io.BytesIO(b"#!/bin/sh"),
            filename="script.sh",
            headers=Headers({"content-type": "text/x-shellscript"}),
        )
        with self.assertRaises(HTTPException) as ctx:
            upload_document_media(doc_id=self.doc.id, file=bad_upload, user=self.admin, db=self.db)
        self.assertEqual(ctx.exception.status_code, 400)

    def test_admin_departments_and_categories_crud(self):
        # Non-admin blocked
        with self.assertRaises(HTTPException) as ctx_403:
            admin_list_departments(current_user=self.gestora_ti, db=self.db)
        self.assertEqual(ctx_403.exception.status_code, 403)

        dept = admin_create_department(
            req=AdminDepartmentCreateRequest(name="Logística Reversa", description="Área de devoluções"),
            current_user=self.admin,
            db=self.db,
        )
        self.assertEqual(dept["slug"], "logistica-reversa")

        # Duplicate slug rejected
        with self.assertRaises(HTTPException) as ctx_dup:
            admin_create_department(
                req=AdminDepartmentCreateRequest(name="Logística Reversa"),
                current_user=self.admin,
                db=self.db,
            )
        self.assertEqual(ctx_dup.exception.status_code, 409)

        updated_dept = admin_update_department(
            dept_id=dept["id"],
            req=AdminDepartmentUpdateRequest(name="Logística e Devoluções", is_active=False),
            current_user=self.admin,
            db=self.db,
        )
        self.assertEqual(updated_dept["name"], "Logística e Devoluções")
        self.assertFalse(updated_dept["is_active"])

        cat = admin_create_category(
            req=AdminCategoryCreateRequest(name="Trocas", department_id=dept["id"]),
            current_user=self.admin,
            db=self.db,
        )
        self.assertEqual(cat["department_id"], dept["id"])
        self.assertTrue(any(c["id"] == cat["id"] for c in admin_list_categories(current_user=self.admin, db=self.db)))

        updated_cat = admin_update_category(
            cat_id=cat["id"],
            req=AdminCategoryUpdateRequest(name="Trocas e Garantias"),
            current_user=self.admin,
            db=self.db,
        )
        self.assertEqual(updated_cat["name"], "Trocas e Garantias")

        deleted = admin_delete_category(cat_id=cat["id"], current_user=self.admin, db=self.db)
        self.assertTrue(deleted["deleted"])

        # Cleanup created department
        self.db.query(Department).filter_by(id=dept["id"]).delete()
        self.db.commit()

    def test_anchored_comment_marks_outdated_when_quote_removed(self):
        details_before = get_document_details(
            dept_slug="ti",
            doc_slug="politica-gestao-senhas",
            db=self.db,
            user=self.admin,
        )
        original_md = details_before["current_version"]["content_markdown"]
        current_ver_num = details_before["current_version"]["version_number"]
        target_quote = "POP-TI-001"

        created = add_comment(
            doc_id=self.doc.id,
            req=AddCommentRequest(
                body="Revisar este título corporativo",
                anchor_data={"quote": target_quote, "version_number": current_ver_num},
            ),
            user=self.admin,
            db=self.db,
        )
        comment_id = created["id"]
        self.assertEqual(created["anchor_data"]["quote"], target_quote)
        self.assertFalse(created["is_anchor_outdated"])

        # Save new draft removing the quoted text
        save_document_draft(
            doc_id=self.doc.id,
            req=SaveDraftRequest(
                content_markdown="# Novo Título Sem Código\n\nTexto atualizado.",
                change_summary="Teste âncora desatualizada",
                expected_version=current_ver_num,
            ),
            user=self.admin,
            db=self.db,
        )

        details_after = get_document_details(
            dept_slug="ti",
            doc_slug="politica-gestao-senhas",
            db=self.db,
            user=self.admin,
        )
        matched = next(c for c in details_after["comments"] if c["id"] == comment_id)
        self.assertTrue(matched["is_anchor_outdated"])
        self.assertEqual(matched["anchor_data"]["quote"], target_quote)

        # Cleanup test comment & restore original content
        self.db.query(Comment).filter_by(id=comment_id).delete()
        self.db.commit()
        save_document_draft(
            doc_id=self.doc.id,
            req=SaveDraftRequest(
                content_markdown=original_md,
                change_summary="Restaurar conteúdo após teste",
            ),
            user=self.admin,
            db=self.db,
        )


if __name__ == "__main__":
    unittest.main()
