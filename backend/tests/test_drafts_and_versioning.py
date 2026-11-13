import unittest
from fastapi import HTTPException

from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Document, DocumentVersion, DocumentDraft, DocumentLock
from app.api import (
    list_documents,
    get_document_details,
    get_document_draft,
    create_document_draft,
    update_document_draft,
    rebase_document_draft,
    publish_document_draft,
    delete_document_draft,
    acquire_document_lock,
    CreateOrUpdateDraftRequest,
    RebaseDraftRequest,
)


class TestDraftsAndVersioning(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.gestora_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.doc = self.db.query(Document).filter_by(slug="politica-gestao-senhas").first()
        self.db.query(DocumentLock).filter_by(document_id=self.doc.id).delete()
        self.db.query(DocumentDraft).filter_by(document_id=self.doc.id).delete()
        self.db.commit()

    def tearDown(self):
        self.db.query(DocumentLock).filter_by(document_id=self.doc.id).delete()
        self.db.query(DocumentDraft).filter_by(document_id=self.doc.id).delete()
        self.db.commit()
        self.db.close()

    def test_drafts_are_isolated_from_published_versions_and_appear_in_draft_filter(self):
        initial_versions_count = (
            self.db.query(DocumentVersion).filter_by(document_id=self.doc.id).count()
        )
        pub_ver = self.db.query(DocumentVersion).filter_by(id=self.doc.published_version_id).first()

        # 1. Criar rascunho sobre documento publicado não altera DocumentVersion
        draft = create_document_draft(
            doc_id=self.doc.id,
            req=CreateOrUpdateDraftRequest(
                title=self.doc.title,
                content_markdown="# Conteúdo em rascunho",
                base_version_number=pub_ver.version_number if pub_ver else 1,
                change_summary="Ajuste em rascunho",
            ),
            user=self.admin,
            db=self.db,
        )
        self.assertEqual(
            self.db.query(DocumentVersion).filter_by(document_id=self.doc.id).count(),
            initial_versions_count,
        )

        # 2. Filtro status='draft' no catálogo retorna o documento publicado que possui rascunho ativo
        draft_docs = list_documents(status="draft", user=self.admin, db=self.db)
        self.assertTrue(any(d["id"] == self.doc.id and d["has_draft"] for d in draft_docs))

        # 3. Detalhes do documento separam drafts[] de versions[]
        details = get_document_details(
            dept_slug=self.doc.department.slug,
            doc_slug=self.doc.slug,
            user=self.admin,
            db=self.db,
        )
        self.assertEqual(len(details["versions"]), initial_versions_count)
        self.assertEqual(len(details["drafts"]), 1)
        self.assertEqual(details["drafts"][0]["id"], draft["id"])

    def test_concurrent_publish_stale_draft_rebase_and_delete(self):
        pub_ver = self.db.query(DocumentVersion).filter_by(id=self.doc.published_version_id).first()
        base_num = pub_ver.version_number

        # Dois rascunhos criados a partir da mesma versão base
        draft_a = create_document_draft(
            doc_id=self.doc.id,
            req=CreateOrUpdateDraftRequest(
                title=self.doc.title,
                content_markdown="# Rascunho A",
                base_version_number=base_num,
            ),
            user=self.admin,
            db=self.db,
        )
        draft_b = create_document_draft(
            doc_id=self.doc.id,
            req=CreateOrUpdateDraftRequest(
                title=self.doc.title,
                content_markdown="# Rascunho B",
                base_version_number=base_num,
            ),
            user=self.gestora_ti,
            db=self.db,
        )

        # Publicação de A gera nova versão publicada (N+1)
        pub_res = publish_document_draft(
            doc_id=self.doc.id,
            draft_id=draft_a["id"],
            user=self.admin,
            db=self.db,
        )
        new_pub_num = pub_res["version_number"]
        self.assertEqual(new_pub_num, base_num + 1)

        # Tentativa de publicar B (base antiga) falha com 409 STALE_DRAFT
        with self.assertRaises(HTTPException) as ctx_stale:
            publish_document_draft(
                doc_id=self.doc.id,
                draft_id=draft_b["id"],
                user=self.gestora_ti,
                db=self.db,
            )
        self.assertEqual(ctx_stale.exception.status_code, 409)
        self.assertEqual(ctx_stale.exception.detail["code"], "STALE_DRAFT")
        self.assertEqual(ctx_stale.exception.detail["latest_published_version_number"], new_pub_num)

        # Rebase atualiza o rascunho B para a versão mais recente e seu conteúdo
        rebased = rebase_document_draft(
            doc_id=self.doc.id,
            draft_id=draft_b["id"],
            req=RebaseDraftRequest(use_latest_content=True),
            user=self.gestora_ti,
            db=self.db,
        )
        self.assertFalse(rebased["is_stale"])
        self.assertEqual(rebased["base_version_number"], new_pub_num)
        self.assertEqual(rebased["content_markdown"], "# Rascunho A")

        # Se outro usuário estiver com lock ativo de edição no documento, publicação é bloqueada com 423
        acquire_document_lock(doc_id=self.doc.id, user=self.admin, db=self.db)
        with self.assertRaises(HTTPException) as ctx_locked:
            publish_document_draft(
                doc_id=self.doc.id,
                draft_id=draft_b["id"],
                user=self.gestora_ti,
                db=self.db,
            )
        self.assertEqual(ctx_locked.exception.status_code, 423)

        # Exclusão do rascunho funciona normalmente
        del_res = delete_document_draft(
            doc_id=self.doc.id,
            draft_id=draft_b["id"],
            user=self.gestora_ti,
            db=self.db,
        )
        self.assertEqual(del_res["draft_id"], draft_b["id"])
        self.assertIsNone(self.db.query(DocumentDraft).filter_by(id=draft_b["id"]).first())

    def test_draft_is_private_to_author_until_submitted_for_review(self):
        pub_ver = self.db.query(DocumentVersion).filter_by(id=self.doc.published_version_id).first()
        reader_user = self.db.query(User).filter_by(username="joao.santos").first()

        # Mariana cria rascunho privado (status='draft')
        draft = create_document_draft(
            doc_id=self.doc.id,
            req=CreateOrUpdateDraftRequest(
                title=self.doc.title,
                content_markdown="# Rascunho Privado",
                base_version_number=pub_ver.version_number if pub_ver else 1,
                status="draft",
            ),
            user=self.gestora_ti,
            db=self.db,
        )

        # Outro usuário (admin) não vê o rascunho privado nos detalhes nem na rota direta
        admin_details = get_document_details(
            dept_slug=self.doc.department.slug,
            doc_slug=self.doc.slug,
            user=self.admin,
            db=self.db,
        )
        self.assertEqual(len(admin_details["drafts"]), 0)
        with self.assertRaises(HTTPException) as ctx_priv:
            get_document_draft(doc_id=self.doc.id, draft_id=draft["id"], user=self.admin, db=self.db)
        self.assertEqual(ctx_priv.exception.status_code, 403)

        # Quando submetido para revisão ('in_review'), admin/publicador passa a ver, mas Leitor continua sem ver
        update_document_draft(
            doc_id=self.doc.id,
            draft_id=draft["id"],
            req=CreateOrUpdateDraftRequest(
                title=self.doc.title,
                content_markdown="# Rascunho em Revisão",
                status="in_review",
            ),
            user=self.gestora_ti,
            db=self.db,
        )
        admin_details_review = get_document_details(
            dept_slug=self.doc.department.slug,
            doc_slug=self.doc.slug,
            user=self.admin,
            db=self.db,
        )
        self.assertEqual(len(admin_details_review["drafts"]), 1)

        if reader_user:
            reader_details = get_document_details(
                dept_slug=self.doc.department.slug,
                doc_slug=self.doc.slug,
                user=reader_user,
                db=self.db,
            )
            self.assertEqual(len(reader_details["drafts"]), 0)
