import unittest
from app.core.database import SessionLocal, Base, engine
from app.seed import seed_database
from app.models.entities import User, Department, Document, DocumentVersion, Comment
from app.api import (
    get_navigation_tree, list_documents, create_document,
    save_document_draft, transition_document,
    get_document_details, get_specific_version,
    add_comment, resolve_comment,
    CreateDocumentRequest, SaveDraftRequest, TransitionRequest, AddCommentRequest
)
from fastapi import HTTPException

class TestOpcaoDNavigationAndEditor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.tecnico_ti = self.db.query(User).filter_by(username="lucas.mendes").first()
        self.gestora_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.gestora_rh = self.db.query(User).filter_by(username="fernanda.souza").first()
        self.leitor = self.db.query(User).filter_by(username="joao.santos").first()
        self.ti_dept = self.db.query(Department).filter_by(slug="ti").first()

    def tearDown(self):
        self.db.close()

    def test_01_tree_navigation_counts_and_isolation(self):
        """Critério de Aceite: Navegação em árvore hierárquica e isolamento por departamento"""
        # Admin enxerga todos os departamentos
        tree_admin = get_navigation_tree(db=self.db, user=self.admin)
        dept_slugs_admin = [d["slug"] for d in tree_admin]
        self.assertIn("ti", dept_slugs_admin)
        self.assertIn("rh", dept_slugs_admin)

        # Gestora RH enxerga apenas RH
        tree_rh = get_navigation_tree(db=self.db, user=self.gestora_rh)
        self.assertEqual(len(tree_rh), 1)
        self.assertEqual(tree_rh[0]["slug"], "rh")

        # Gestora TI enxerga apenas TI
        tree_ti = get_navigation_tree(db=self.db, user=self.gestora_ti)
        self.assertEqual(len(tree_ti), 1)
        self.assertEqual(tree_ti[0]["slug"], "ti")

    def test_02_full_sop_lifecycle_draft_to_publish(self):
        """Critério de Aceite: Ciclo de vida completo do procedimento com governança RBAC"""
        # 1. Técnico cria novo procedimento de TI em Rascunho
        create_req = CreateDocumentRequest(
            title="POP-TI-101: Backup em Nuvem e Retenção",
            slug="pop-ti-101-backup-nuvem",
            department_id=self.ti_dept.id,
            description="Política operacional de backup imutável",
            content_markdown="# Backup Corporativo\n\nProcedimento padrão de rotina diária.",
            tags=["backup", "segurança", "ti"]
        )
        created = create_document(req=create_req, user=self.tecnico_ti, db=self.db)
        self.assertEqual(created["slug"], "pop-ti-101-backup-nuvem")

        doc = self.db.query(Document).filter_by(slug="pop-ti-101-backup-nuvem").first()
        self.assertIsNotNone(doc)
        self.assertEqual(doc.status, "draft")

        # 2. Leitor de Logística NÃO pode ver o rascunho de TI
        docs_leitor = list_documents(dept="ti", status="draft", user=self.leitor, db=self.db)
        self.assertEqual(len(docs_leitor), 0)

        # 3. Edição do Rascunho com salvamento de nova versão (v2)
        save_req = SaveDraftRequest(
            title="POP-TI-101: Backup em Nuvem e Retenção Offsite",
            content_markdown="# Backup Corporativo Atualizado\n\n| Item | Periodicidade |\n|---|---|\n| Full | Semanal |\n| Incr | Diário |",
            change_summary="Adicionada tabela de periodicidade",
            expected_version=1
        )
        saved = save_document_draft(doc_id=doc.id, req=save_req, user=self.tecnico_ti, db=self.db)
        self.assertEqual(saved["version_number"], 2)

        # 4. Controle de concorrência otimista (tenta salvar com expected_version defasada)
        conflict_req = SaveDraftRequest(
            content_markdown="Tentativa com versão defasada",
            expected_version=1
        )
        with self.assertRaises(HTTPException) as cm:
            save_document_draft(doc_id=doc.id, req=conflict_req, user=self.tecnico_ti, db=self.db)
        self.assertEqual(cm.exception.status_code, 409)

        # 5. Técnico submete o rascunho para revisão da gerência
        trans_req = TransitionRequest(target_status="in_review")
        transition_document(doc_id=doc.id, req=trans_req, user=self.tecnico_ti, db=self.db)
        self.db.refresh(doc)
        self.assertEqual(doc.status, "in_review")

        # 6. Técnico tenta publicar diretamente (sem permissão de publicação) -> Deve ser 403 Forbidden
        pub_req = TransitionRequest(target_status="published")
        with self.assertRaises(HTTPException) as cm_pub:
            transition_document(doc_id=doc.id, req=pub_req, user=self.tecnico_ti, db=self.db)
        self.assertEqual(cm_pub.exception.status_code, 403)

        # 7. Administrador aprova e publica a versão
        transition_document(doc_id=doc.id, req=pub_req, user=self.admin, db=self.db)
        self.db.refresh(doc)
        self.assertEqual(doc.status, "published")

        # 8. Agora o Leitor comum consegue visualizar o documento publicado
        docs_leitor_pub = list_documents(dept="ti", status="published", user=self.leitor, db=self.db)
        published_slugs = [d["slug"] for d in docs_leitor_pub]
        self.assertIn("pop-ti-101-backup-nuvem", published_slugs)

    def test_03_comment_review_loop_and_version_snapshots(self):
        """Critério de Aceite: Ciclo de comentários e consulta a snapshots imutáveis de versões"""
        doc = self.db.query(Document).filter_by(slug="pop-ti-101-backup-nuvem").first()
        self.assertIsNotNone(doc)

        # 1. Administrador inclui comentário de revisão
        comment_req = AddCommentRequest(
            body="Favor verificar se a cópia offsite possui criptografia AES-256.",
            anchor_data={"block": 2}
        )
        comm_res = add_comment(doc_id=doc.id, req=comment_req, user=self.admin, db=self.db)
        self.assertIn("comment_id", comm_res)
        comment_id = comm_res["comment_id"]

        # 2. Técnico resolve o comentário
        res_toggle = resolve_comment(comment_id=comment_id, user=self.tecnico_ti, db=self.db)
        self.assertTrue(res_toggle["is_resolved"])

        # 3. Consulta de snapshot histórico da versão 1
        snap_v1 = get_specific_version(doc_id=doc.id, version_number=1, user=self.tecnico_ti, db=self.db)
        self.assertEqual(snap_v1["version_number"], 1)
        self.assertIn("Procedimento padrão de rotina diária", snap_v1["content_markdown"])

        # 4. Consulta de snapshot da versão 2
        snap_v2 = get_specific_version(doc_id=doc.id, version_number=2, user=self.tecnico_ti, db=self.db)
        self.assertEqual(snap_v2["version_number"], 2)
        self.assertIn("Backup Corporativo Atualizado", snap_v2["content_markdown"])

    def test_04_instant_search_filtering(self):
        """Critério de Aceite: Busca instantânea por termo nos procedimentos"""
        results = list_documents(search="backup", user=self.admin, db=self.db)
        self.assertTrue(any(d["slug"] == "pop-ti-101-backup-nuvem" for d in results))

if __name__ == "__main__":
    unittest.main()
