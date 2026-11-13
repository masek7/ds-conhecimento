import io
import zipfile
from docx import Document as DocxBuilder
from fastapi import HTTPException
from starlette.datastructures import UploadFile

from app.api import docx_batch_upload
from app.core.database import Base, engine, SessionLocal
from app.models.entities import Department, Document, User
from app.seed import seed_database


def _make_docx_bytes(title: str, body: str) -> bytes:
    doc = DocxBuilder()
    doc.add_heading(title, level=1)
    doc.add_paragraph(body)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _setup_db():
    Base.metadata.create_all(bind=engine)
    seed_database()
    return SessionLocal()


def test_batch_import_zip_creates_drafts_resolves_duplicate_slugs_and_isolates_corrupt_files():
    db = _setup_db()
    try:
        admin_user = db.query(User).filter_by(username="admin").first()
        dept = db.query(Department).first()
        assert admin_user is not None
        assert dept is not None

        valid_1 = _make_docx_bytes("Manual de Compras Lote", "Conteúdo normativo 1.")
        valid_2 = _make_docx_bytes("Manual de Compras Lote", "Conteúdo normativo duplicado.")

        zip_buf = io.BytesIO()
        with zipfile.ZipFile(zip_buf, "w") as zf:
            zf.writestr("Compras/Manual1.docx", valid_1)
            zf.writestr("Compras/Manual2.docx", valid_2)
            zf.writestr("__MACOSX/Compras/._Manual1.docx", b"junk")
            zf.writestr("Compras/~$Manual1.docx", b"lock")
            zf.writestr("Compras/corrompido.docx", b"not-a-zip")

        upload = UploadFile(file=io.BytesIO(zip_buf.getvalue()), filename="dropbox-compras.zip")
        payload = docx_batch_upload(
            department_id=dept.id,
            category_id=None,
            files=[upload],
            user=admin_user,
            db=db,
        )

        assert payload["imported_count"] == 2
        assert payload["failed_count"] == 1

        imported = [i for i in payload["items"] if i["status"] == "imported"]
        failed = [i for i in payload["items"] if i["status"] == "error"]
        assert len(imported) == 2
        assert len(failed) == 1
        assert failed[0]["filename"] == "corrompido.docx"
        assert imported[0]["slug"] != imported[1]["slug"]

        for item in imported:
            doc = db.query(Document).filter_by(id=item["document_id"]).first()
            assert doc is not None
            assert doc.status == "draft"
            assert doc.department_id == dept.id
    finally:
        db.close()


def test_batch_import_requires_import_permission_and_valid_extension():
    db = _setup_db()
    try:
        reader_user = db.query(User).filter_by(username="joao.santos").first()
        admin_user = db.query(User).filter_by(username="admin").first()
        dept = db.query(Department).first()
        assert reader_user is not None
        assert admin_user is not None
        assert dept is not None

        docx_upload = UploadFile(
            file=io.BytesIO(_make_docx_bytes("Teste", "Texto")),
            filename="doc.docx",
        )
        try:
            docx_batch_upload(
                department_id=dept.id,
                category_id=None,
                files=[docx_upload],
                user=reader_user,
                db=db,
            )
            assert False, "Esperado HTTPException 403 para leitor"
        except HTTPException as exc:
            assert exc.status_code == 403

        bad_upload = UploadFile(file=io.BytesIO(b"hello"), filename="manual.txt")
        try:
            docx_batch_upload(
                department_id=dept.id,
                category_id=None,
                files=[bad_upload],
                user=admin_user,
                db=db,
            )
            assert False, "Esperado HTTPException 400 para extensão inválida"
        except HTTPException as exc:
            assert exc.status_code == 400
    finally:
        db.close()
