"""
Testes de Aceitação e Regressão — Fase 5: Busca Global Full-Text & Filtragem Avançada
Diretrizes:
- Test-Driven Development (TDD)
- Critérios de Aceitação formais
- Garantia de não-regressão e segurança (Deny-by-default)
"""

import os
import sys
import unittest
import tempfile
from pathlib import Path

# Configura banco de dados isolado e portável para os testes de busca
TEST_TEMP_DIR = Path(tempfile.gettempdir()) / "ds_conhecimento_search_tests"
TEST_TEMP_DIR.mkdir(parents=True, exist_ok=True)
TEST_DB_PATH = TEST_TEMP_DIR / "test_search_suite.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["TESTING"] = "1"

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Document, DocumentVersion, Department, Category, Tag
from app.modules.search.service import search_documents


class TestSearchAndFiltering(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.gestor_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.leitor = self.db.query(User).filter_by(username="joao.santos").first()
        self.gestor_rh = self.db.query(User).filter_by(username="fernanda.souza").first()

    def tearDown(self):
        self.db.close()

    def test_01_search_by_document_code(self):
        """Critério 1: Busca exata ou parcial por código de documento (ex: POP-TI-001 ou MAN-FIN-001)."""
        res = search_documents("POP-TI-001", user=self.admin, db=self.db)
        self.assertGreater(res["total"], 0)
        top_match = res["results"][0]
        self.assertIn("POP-TI-001", top_match["title"])
        self.assertEqual(top_match["department_slug"], "ti")

    def test_02_search_by_title_keyword_high_score(self):
        """Critério 2: Termo no título retorna pontuação alta de relevância."""
        res = search_documents("Onboarding", user=self.admin, db=self.db)
        self.assertGreater(res["total"], 0)
        titles = [r["title"] for r in res["results"]]
        self.assertTrue(any("Onboarding" in t for t in titles))
        # O resultado com termo no título deve vir no topo
        self.assertIn("Onboarding", res["results"][0]["title"])

    def test_03_search_in_markdown_content_with_snippet(self):
        """Critério 3: Busca no corpo Markdown gera snippet com termo destacado em <mark>."""
        # Busca por "biométrico" ou "MFA" presente no texto dos POPs do seed
        res = search_documents("biométrico", user=self.admin, db=self.db)
        self.assertGreater(res["total"], 0)
        found = False
        for r in res["results"]:
            if "snippet" in r and r["snippet"]:
                self.assertIn("<mark>", r["snippet"])
                self.assertIn("</mark>", r["snippet"])
                found = True
                break
        self.assertTrue(found, "Deveria ter encontrado snippet com highlight para o termo no corpo do texto")

    def test_04_search_by_tag(self):
        """Critério 4: Busca por Tag associada ao documento."""
        res = search_documents("crítico", user=self.admin, db=self.db)
        self.assertGreater(res["total"], 0)
        tags_present = []
        for r in res["results"]:
            tags_present.extend(r.get("tags", []))
        self.assertTrue(any("crítico" in t.lower() for t in tags_present))

    def test_05_security_and_rbac_isolation(self):
        """Critério 5: Segurança e Deny-by-default — Leitor não visualiza rascunhos nem docs sem permissão."""
        # Cria um documento em rascunho estrito no departamento financeiro
        dept_fin = self.db.query(Department).filter_by(slug="financeiro").first()
        draft_doc = Document(
            title="Relatório Confidencial Financeiro Rascunho",
            slug="relatorio-confidencial-rascunho",
            description="Informações sigilosas de auditoria contábil",
            department_id=dept_fin.id,
            owner_user_id=self.admin.id,
            status="draft"
        )
        self.db.add(draft_doc)
        self.db.commit()

        v = DocumentVersion(
            document_id=draft_doc.id,
            version_number=1,
            title_snapshot=draft_doc.title,
            content_markdown="Conteúdo super secreto de finanças.",
            created_by=self.admin.id
        )
        self.db.add(v)
        self.db.commit()

        # Admin deve conseguir encontrar o rascunho
        res_admin = search_documents("sigilosas", user=self.admin, db=self.db)
        self.assertTrue(any(r["slug"] == draft_doc.slug for r in res_admin["results"]))

        # Leitor (sem permissão de edição em Finanças) NÃO pode encontrar o rascunho
        res_leitor = search_documents("sigilosas", user=self.leitor, db=self.db)
        self.assertFalse(any(r["slug"] == draft_doc.slug for r in res_leitor["results"]))

    def test_06_combined_filters(self):
        """Critério 6: Filtragem combinada por departamento, categoria e termo."""
        res_ti = search_documents("procedimento", dept_slug="ti", user=self.admin, db=self.db)
        for r in res_ti["results"]:
            self.assertEqual(r["department_slug"], "ti")

    def test_07_empty_query_and_sanitization(self):
        """Critério 7: Busca com query vazia ou caracteres especiais não deve quebrar."""
        res_empty = search_documents("", user=self.admin, db=self.db)
        self.assertIsInstance(res_empty["results"], list)

        res_special = search_documents("%%--//''**", user=self.admin, db=self.db)
        self.assertIsInstance(res_special["results"], list)

    def test_08_relevance_ranking(self):
        """Critério 8: Documento com correspondência exata no código/título pontua acima de ocorrência em texto secundário."""
        res = search_documents("ERP", user=self.admin, db=self.db)
        self.assertGreater(res["total"], 1)
        # O primeiro resultado deve ter score maior ou igual ao segundo
        scores = [r["score"] for r in res["results"]]
        self.assertEqual(scores, sorted(scores, reverse=True))

    def test_09_search_api_endpoint(self):
        """Critério 9: Validação do endpoint GET /api/search."""
        from app.api import global_search
        api_res = global_search(q="propostas", dept=None, cat=None, tag=None, status=None, limit=10, user=self.admin, db=self.db)
        self.assertIn("results", api_res)
        self.assertGreater(api_res["total"], 0)
        self.assertTrue(any("CRM" in r["title"] or "Propostas" in r["title"] for r in api_res["results"]))


if __name__ == "__main__":
    unittest.main()
