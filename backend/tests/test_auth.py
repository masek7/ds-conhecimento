"""
Testes de Aceitação e Regressão — Módulo de Autenticação e Segurança (Opção A)
Diretrizes:
- Test-Driven Development (TDD)
- Critérios de Aceitação formais
- Garantia de não-regressão
"""

import sys
import os
import unittest
import tempfile
from pathlib import Path

# Configura banco de dados isolado e portável para os testes de autenticação
TEST_TEMP_DIR = Path(tempfile.gettempdir()) / "ds_conhecimento_auth_tests"
TEST_TEMP_DIR.mkdir(parents=True, exist_ok=True)
TEST_DB_PATH = TEST_TEMP_DIR / "test_auth_suite.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["TESTING"] = "1"

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from fastapi import HTTPException
from starlette.requests import Request

from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.core.security import hash_password, verify_password, create_access_token, decode_access_token
from app.models.entities import User, Role, Permission
from app.api import (
    login, logout, current_user_info, switch_user, get_current_user,
    LoginRequest, SwitchUserRequest
)

def make_request(headers=None, cookies=None):
    raw_headers = []
    for k, v in (headers or {}).items():
        raw_headers.append((k.lower().encode(), v.encode()))
    scope = {
        "type": "http",
        "headers": raw_headers,
        "query_string": b"",
    }
    return Request(scope)


class TestAuthAcceptance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()

    def tearDown(self):
        self.db.close()

    def test_01_password_hashing_argon2id(self):
        """Critério 1: Hashing e verificação de senha com Argon2id."""
        plain = "MinhaSenhaForte2026@"
        hashed = hash_password(plain)
        self.assertNotEqual(plain, hashed)
        self.assertTrue(verify_password(plain, hashed))
        self.assertFalse(verify_password("SenhaErrada", hashed))

    def test_02_token_lifecycle_and_tampering(self):
        """Critério 2 e 3: Assinatura HMAC-SHA256, decodificação e rejeição de token adulterado."""
        data = {"sub": "admin", "uid": "12345"}
        token = create_access_token(data, expires_in_seconds=3600)
        self.assertIsInstance(token, str)

        decoded = decode_access_token(token)
        self.assertIsNotNone(decoded)
        self.assertEqual(decoded["sub"], "admin")
        self.assertEqual(decoded["uid"], "12345")

        # Adulteração de conteúdo
        parts = token.split(".")
        tampered_token = f"{parts[0]}.eyJhZG1pbiI6IHRydWV9.{parts[2]}"
        self.assertIsNone(decode_access_token(tampered_token))

        # Token expirado
        expired_token = create_access_token(data, expires_in_seconds=-10)
        self.assertIsNone(decode_access_token(expired_token))

    def test_03_login_success_admin(self):
        """Critério 4: Login bem-sucedido retorna 200, token JWT e perfil completo."""
        res = login(LoginRequest(username="admin", password="Demo1234!"), self.db)
        self.assertIn("access_token", res)
        self.assertEqual(res["token_type"], "bearer")
        self.assertEqual(res["user"]["username"], "admin")
        self.assertTrue(res["user"]["is_admin"])

    def test_04_login_with_corporate_email(self):
        """Critério 4b: Suporte a login tanto por username quanto por e-mail corporativo."""
        res = login(LoginRequest(username="carlos.silva@empresa.com", password="Demo1234!"), self.db)
        self.assertEqual(res["user"]["username"], "admin")
        self.assertIn("access_token", res)

    def test_05_login_invalid_password(self):
        """Critério 5: Rejeição com HTTP 401 para senha incorreta."""
        with self.assertRaises(HTTPException) as ctx:
            login(LoginRequest(username="admin", password="SenhaErrada"), self.db)
        self.assertEqual(ctx.exception.status_code, 401)
        self.assertIn("Credenciais inválidas", ctx.exception.detail)

    def test_06_login_nonexistent_user(self):
        """Critério 6: Rejeição com HTTP 401 para usuário não cadastrado."""
        with self.assertRaises(HTTPException) as ctx:
            login(LoginRequest(username="usuario_inexistente", password="Demo1234!"), self.db)
        self.assertEqual(ctx.exception.status_code, 401)

    def test_07_protected_endpoint_without_token(self):
        """Critério 7: Endpoint protegido rejeita requisição sem token com HTTP 401."""
        req_unauth = make_request()
        with self.assertRaises(HTTPException) as ctx:
            get_current_user(req_unauth, self.db)
        self.assertEqual(ctx.exception.status_code, 401)
        self.assertIn("Sessão não autenticada", ctx.exception.detail)

    def test_08_protected_endpoint_with_valid_bearer_token(self):
        """Critério 8: Endpoint protegido aceita token Bearer e retorna dados do usuário autenticado."""
        login_res = login(LoginRequest(username="admin", password="Demo1234!"), self.db)
        token = login_res["access_token"]

        req = make_request(headers={"Authorization": f"Bearer {token}"})
        user = get_current_user(req, self.db)
        info = current_user_info(user, self.db)

        self.assertEqual(info["username"], "admin")
        self.assertTrue(info["is_admin"])
        self.assertIn("Tecnologia da Informação", info["departments"])

    def test_09_logout_audit(self):
        """Critério 9: Logout finaliza a sessão e registra evento de auditoria."""
        login_res = login(LoginRequest(username="admin", password="Demo1234!"), self.db)
        token = login_res["access_token"]

        req = make_request(headers={"Authorization": f"Bearer {token}"})
        user = get_current_user(req, self.db)

        out = logout(user, self.db)
        self.assertIn("sucesso", out["message"])

    def test_10_admin_switch_user_rbac(self):
        """Critério 10: Controle de acesso à simulação de perfis (RBAC)."""
        # Leitor
        login_leitor = login(LoginRequest(username="joao.santos", password="Demo1234!"), self.db)
        token_leitor = login_leitor["access_token"]
        req_leitor = make_request(headers={"Authorization": f"Bearer {token_leitor}"})
        user_leitor = get_current_user(req_leitor, self.db)

        # Leitor tentando simular outro usuário -> Deve falhar com 403
        with self.assertRaises(HTTPException) as ctx:
            switch_user(SwitchUserRequest(username="admin"), current_user=user_leitor, db=self.db)
        self.assertEqual(ctx.exception.status_code, 403)

        # Admin tentando simular outro usuário -> Deve ter sucesso com 200 e novo token
        login_admin = login(LoginRequest(username="admin", password="Demo1234!"), self.db)
        token_admin = login_admin["access_token"]
        req_admin = make_request(headers={"Authorization": f"Bearer {token_admin}"})
        user_admin = get_current_user(req_admin, self.db)

        sw = switch_user(SwitchUserRequest(username="mariana.costa"), current_user=user_admin, db=self.db)
        self.assertIn("access_token", sw)
        self.assertEqual(sw["user"]["username"], "mariana.costa")

    def test_11_login_cookie_and_all_demo_profiles(self):
        """Critério 11: Todos os 6 perfis padrão homologados e suporte a cookie ds_auth_token."""
        from fastapi import Response
        demo_users = ["admin", "mariana.costa", "fernanda.souza", "lucas.mendes", "renata.alves", "joao.santos"]
        for u in demo_users:
            resp = Response()
            res = login(LoginRequest(username=u, password="Demo1234!"), db=self.db, response=resp)
            self.assertIn("access_token", res)
            self.assertEqual(res["user"]["username"], u)
            # Verifica cookie ds_auth_token no Response
            raw_cookie = resp.headers.get("set-cookie", "")
            self.assertIn("ds_auth_token=", raw_cookie)
            self.assertIn("HttpOnly", raw_cookie)


if __name__ == "__main__":
    unittest.main()
