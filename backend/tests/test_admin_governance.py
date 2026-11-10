"""
Testes de Aceitação e Regressão — Fase 7: Painel Administrativo de Usuários & Governança Corporativa
Diretrizes:
- Test-Driven Development (TDD)
- Critérios de Aceitação formais
- Garantia de isolamento RBAC (apenas Administradores)
- Auditoria pericial e exportação CSV RFC 4180
"""

import os
import sys
import unittest
import tempfile
from pathlib import Path

# Configura banco de dados isolado e portável para os testes de governança
TEST_TEMP_DIR = Path(tempfile.gettempdir()) / "ds_conhecimento_admin_tests"
TEST_TEMP_DIR.mkdir(parents=True, exist_ok=True)
TEST_DB_PATH = TEST_TEMP_DIR / "test_admin_suite.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["TESTING"] = "1"

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import HTTPException
from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.core.security import verify_password
from app.models.entities import User, Role, Department, AuditLog
from app.api import (
    login, LoginRequest,
    admin_list_users, admin_create_user, admin_update_user,
    admin_toggle_user_status, admin_list_audit_logs, admin_export_audit_csv,
    AdminCreateUserRequest, AdminUpdateUserRequest, AdminUserStatusRequest
)


class TestAdminGovernance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()
        self.admin = self.db.query(User).filter_by(username="admin").first()
        self.gestor_ti = self.db.query(User).filter_by(username="mariana.costa").first()
        self.leitor = self.db.query(User).filter_by(username="joao.santos").first()

    def tearDown(self):
        self.db.close()

    def test_01_admin_list_users(self):
        """Critério 1: Administrador lista todos os usuários com papéis e departamentos."""
        users_list = admin_list_users(current_user=self.admin, db=self.db)
        self.assertIsInstance(users_list, list)
        self.assertGreaterEqual(len(users_list), 6)
        usernames = [u["username"] for u in users_list]
        self.assertIn("admin", usernames)
        self.assertIn("mariana.costa", usernames)
        self.assertIn("joao.santos", usernames)

    def test_02_non_admin_forbidden_user_management(self):
        """Critério 2: Usuário comum ou gestor não-admin recebe 403 Forbidden ao acessar governança."""
        with self.assertRaises(HTTPException) as ctx:
            admin_list_users(current_user=self.leitor, db=self.db)
        self.assertEqual(ctx.exception.status_code, 403)

        with self.assertRaises(HTTPException) as ctx:
            admin_create_user(
                req=AdminCreateUserRequest(
                    username="novo.tentativa",
                    display_name="Novo Tentativa",
                    password="Password123!"
                ),
                current_user=self.gestor_ti,
                db=self.db
            )
        self.assertEqual(ctx.exception.status_code, 403)

    def test_03_admin_create_user_success(self):
        """Critério 3: Administrador cria novo colaborador com senha Argon2id, papel e departamento."""
        req = AdminCreateUserRequest(
            username="roberto.almeida",
            display_name="Roberto Almeida (Auditor)",
            email="roberto.almeida@empresa.com",
            password="SenhaSegura2026!",
            is_active=True,
            global_role="Leitor",
            departments=["financeiro"],
            department_roles={"financeiro": "Revisor"}
        )
        res = admin_create_user(req=req, current_user=self.admin, db=self.db)
        self.assertEqual(res["username"], "roberto.almeida")
        self.assertEqual(res["display_name"], "Roberto Almeida (Auditor)")

        # Verifica se gravou no banco com hash seguro
        created_user = self.db.query(User).filter_by(username="roberto.almeida").first()
        self.assertIsNotNone(created_user)
        self.assertTrue(verify_password("SenhaSegura2026!", created_user.password_hash))

        # Testa login do novo usuário
        login_res = login(LoginRequest(username="roberto.almeida", password="SenhaSegura2026!"), db=self.db)
        self.assertIn("access_token", login_res)

    def test_04_create_user_duplicate_username_fails(self):
        """Critério 4: Rejeição com HTTP 400 para tentativa de criar usuário com username duplicado."""
        req = AdminCreateUserRequest(
            username="admin",
            display_name="Admin Duplicado",
            password="Password123!"
        )
        with self.assertRaises(HTTPException) as ctx:
            admin_create_user(req=req, current_user=self.admin, db=self.db)
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("já existe", ctx.exception.detail.lower())

    def test_05_admin_update_user_and_toggle_status(self):
        """Critério 5: Administrador edita dados e desativa/reativa usuário."""
        target_user = self.db.query(User).filter_by(username="roberto.almeida").first()
        self.assertIsNotNone(target_user)

        # Atualiza nome
        update_req = AdminUpdateUserRequest(
            display_name="Roberto Almeida Jr. (Auditor Sênior)",
            email="roberto.jr@empresa.com"
        )
        up_res = admin_update_user(user_id=target_user.id, req=update_req, current_user=self.admin, db=self.db)
        self.assertEqual(up_res["display_name"], "Roberto Almeida Jr. (Auditor Sênior)")

        # Desativa usuário via PATCH
        status_res = admin_toggle_user_status(
            user_id=target_user.id,
            req=AdminUserStatusRequest(is_active=False),
            current_user=self.admin,
            db=self.db
        )
        self.assertFalse(status_res["is_active"])

    def test_06_deactivated_user_cannot_login(self):
        """Critério 6: Usuário inativado tem seu login bloqueado com HTTP 403."""
        with self.assertRaises(HTTPException) as ctx:
            login(LoginRequest(username="roberto.almeida", password="SenhaSegura2026!"), db=self.db)
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertIn("bloqueado", ctx.exception.detail.lower())

    def test_07_audit_logs_filtering(self):
        """Critério 7: Administrador consulta logs de auditoria com paginação e filtros."""
        logs_res = admin_list_audit_logs(
            action="admin.create_user",
            actor_username="admin",
            limit=10,
            offset=0,
            current_user=self.admin,
            db=self.db
        )
        self.assertIn("logs", logs_res)
        self.assertGreaterEqual(logs_res["total"], 1)
        first_log = logs_res["logs"][0]
        self.assertEqual(first_log["action"], "admin.create_user")

    def test_08_non_admin_forbidden_audit(self):
        """Critério 8: Não-administrador recebe HTTP 403 ao tentar visualizar ou exportar auditoria."""
        with self.assertRaises(HTTPException) as ctx:
            admin_list_audit_logs(current_user=self.leitor, db=self.db)
        self.assertEqual(ctx.exception.status_code, 403)

        with self.assertRaises(HTTPException) as ctx:
            admin_export_audit_csv(current_user=self.gestor_ti, db=self.db)
        self.assertEqual(ctx.exception.status_code, 403)

    def test_09_audit_export_csv(self):
        """Critério 9: Exportação de trilha de auditoria em CSV formato RFC 4180 com UTF-8 BOM."""
        csv_resp = admin_export_audit_csv(current_user=self.admin, db=self.db)
        content = csv_resp.body.decode("utf-8-sig")
        lines = [line.strip() for line in content.strip().split("\n")]
        self.assertGreater(len(lines), 1)
        # Cabeçalhos obrigatórios do padrão RFC 4180
        headers = lines[0].split(",")
        self.assertIn('"Data/Hora (UTC)"', headers)
        self.assertIn('"Ação"', headers)
        self.assertIn('"Usuário Ator"', headers)
        self.assertIn('"Tipo Alvo"', headers)


if __name__ == "__main__":
    unittest.main()
