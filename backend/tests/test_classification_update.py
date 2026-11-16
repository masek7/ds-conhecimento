import unittest
from fastapi import HTTPException

from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Department, Category, Document, DocumentLock
from app.api import (
    update_document_classification,
    acquire_document_lock,
    UpdateDocumentClassificationRequest,
)


class TestDocumentClassificationUpdate(unittest.TestCase):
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
        self.doc = self.db.query(Document).filter_by(slug="politica-gestao-senhas").first()
        self.original_dept_id = self.doc.department_id
        self.original_cat_id = self.doc.category_id
        self.db.query(DocumentLock).filter_by(document_id=self.doc.id).delete()
        self.db.commit()

    def tearDown(self):
        self.doc.department_id = self.original_dept_id
        self.doc.category_id = self.original_cat_id
        self.db.query(DocumentLock).filter_by(document_id=self.doc.id).delete()
        self.db.commit()
        self.db.close()

    def test_01_change_category_within_department_and_move_department_as_admin(self):
        cat_erp = self.db.query(Category).filter_by(slug="erp-corporativo").first()
        cat_global = self.db.query(Category).filter_by(slug="politicas-corporativas").first()

        # 1. Editor TI altera categoria dentro de TI
        res_cat = update_document_classification(
            doc_id=self.doc.id,
            req=UpdateDocumentClassificationRequest(
                department_id=self.dept_ti.id,
                category_id=cat_erp.id,
            ),
            user=self.editor_ti,
            db=self.db,
        )
        self.assertEqual(res_cat["category"]["id"], cat_erp.id)

        # 2. Admin move o documento para RH usando categoria global
        res_move = update_document_classification(
            doc_id=self.doc.id,
            req=UpdateDocumentClassificationRequest(
                department_id=self.dept_rh.id,
                category_id=cat_global.id,
            ),
            user=self.admin,
            db=self.db,
        )
        self.assertEqual(res_move["department"]["slug"], "rh")
        self.assertEqual(res_move["category"]["id"], cat_global.id)

    def test_02_reject_leitor_incompatible_category_no_dest_access_and_active_lock(self):
        cat_rh = self.db.query(Category).filter_by(slug="onboarding").first()

        # 1. Leitor -> 403
        with self.assertRaises(HTTPException) as ctx_leitor:
            update_document_classification(
                doc_id=self.doc.id,
                req=UpdateDocumentClassificationRequest(department_id=self.dept_ti.id, category_id=None),
                user=self.leitor,
                db=self.db,
            )
        self.assertEqual(ctx_leitor.exception.status_code, 403)

        # 2. Categoria de RH aplicada em documento de TI -> 400
        with self.assertRaises(HTTPException) as ctx_cat:
            update_document_classification(
                doc_id=self.doc.id,
                req=UpdateDocumentClassificationRequest(department_id=self.dept_ti.id, category_id=cat_rh.id),
                user=self.admin,
                db=self.db,
            )
        self.assertEqual(ctx_cat.exception.status_code, 400)

        # 3. Editor de TI tentando mover para RH sem vínculo em RH -> 403
        with self.assertRaises(HTTPException) as ctx_dest:
            update_document_classification(
                doc_id=self.doc.id,
                req=UpdateDocumentClassificationRequest(department_id=self.dept_rh.id, category_id=None),
                user=self.editor_ti,
                db=self.db,
            )
        self.assertEqual(ctx_dest.exception.status_code, 403)

        # 4. Lock ativo por outro usuário -> 423
        acquire_document_lock(doc_id=self.doc.id, user=self.admin, db=self.db)
        with self.assertRaises(HTTPException) as ctx_lock:
            update_document_classification(
                doc_id=self.doc.id,
                req=UpdateDocumentClassificationRequest(department_id=self.dept_ti.id, category_id=None),
                user=self.editor_ti,
                db=self.db,
            )
        self.assertEqual(ctx_lock.exception.status_code, 423)
