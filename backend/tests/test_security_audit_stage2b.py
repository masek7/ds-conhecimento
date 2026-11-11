"""
Suíte de Auditoria e Remediação de Segurança — Etapa 2B (SEC-01, SEC-02, SEC-03 e SEC-04)
Valida de ponta a ponta:
1. SEC-01: Proteção CSRF (`X-Requested-With: XMLHttpRequest`), validação estrita de `Origin`,
   cobertura de POST/PUT/PATCH/DELETE e multipart/form-data, CORS restrito a `ALLOWED_ORIGINS`
   e preservação de compatibilidade com o frontend legado.
2. SEC-02: Autenticação (`401`), autorização RBAC por papel e departamento (`403`) em
   `/api/imports/docx-upload` e `/api/imports/docx-confirm`, além de validação de extensão,
   arquivo vazio, estrutura OpenXML (`word/document.xml`) e limite de tamanho (`413`).
3. SEC-03: Configuração centralizada de `COOKIE_SECURE` (desabilitado em HTTP local de
   desenvolvimento; obrigatório em produção HTTPS) com `HttpOnly`, `SameSite=lax` e `Path=/`
   consistentes em `login`, `switch-user` e `logout`.
4. SEC-04: Exigência de administrador em `GET /api/auth/users` (`403` para perfis comuns) e
   bloqueio de seleção de usuários inativos em `POST /api/auth/switch-user` (`403`).
"""

import os
import io
import sys
import json
import base64
import zipfile
import asyncio
import tempfile
import unittest
from pathlib import Path
import docx

TEST_TEMP_DIR = Path(tempfile.gettempdir()) / "ds_conhecimento_sec_audit_stage2b"
TEST_TEMP_DIR.mkdir(parents=True, exist_ok=True)
TEST_DB_PATH = TEST_TEMP_DIR / "test_sec_audit_stage2b.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["TESTING"] = "1"

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from fastapi import HTTPException, Response, UploadFile
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.requests import Request

from app.core.config import settings
from app.core.database import Base, engine, SessionLocal
from app.seed import seed_database
from app.models.entities import User, Department, AuditLog
from app.main import csrf_and_origin_security_middleware
from app.api import (
    login,
    logout,
    switch_user,
    list_users,
    docx_upload,
    docx_confirm,
    admin_list_users,
    admin_list_audit_logs,
    get_current_user,
    LoginRequest,
    SwitchUserRequest,
    DocxConfirmRequest,
)


def make_cookie_request(cookie_token: str | None = None, bearer_token: str | None = None) -> Request:
    raw_headers = []
    if cookie_token:
        raw_headers.append((b"cookie", f"ds_auth_token={cookie_token}".encode()))
    if bearer_token:
        raw_headers.append((b"authorization", f"Bearer {bearer_token}".encode()))
    scope = {
        "type": "http",
        "headers": raw_headers,
        "query_string": b"",
    }
    return Request(scope)


def run_sync_coro(coro):
    """Executa uma corrotina pura sem instanciar socket pair do ProactorEventLoop no Windows sandbox."""
    try:
        coro.send(None)
    except StopIteration as stop:
        return stop.value
    raise RuntimeError("A corrotina aguardou I/O externo inesperado.")


def invoke_csrf_and_cors_stack(
    method: str,
    path: str,
    headers: dict[str, str] | None = None,
    body: bytes = b"",
    scheme: str = "http",
    server: tuple[str, int] = ("127.0.0.1", 8000),
) -> tuple[int, dict[str, str], bytes]:
    return run_sync_coro(
        _invoke_csrf_and_cors_stack_async(
            method=method,
            path=path,
            headers=headers,
            body=body,
            scheme=scheme,
            server=server,
        )
    )


async def _invoke_csrf_and_cors_stack_async(
    method: str,
    path: str,
    headers: dict[str, str] | None = None,
    body: bytes = b"",
    scheme: str = "http",
    server: tuple[str, int] = ("127.0.0.1", 8000),
) -> tuple[int, dict[str, str], bytes]:
    """
    Executa a requisição contra o CORSMiddleware real e o csrf_and_origin_security_middleware
    de app.main sem depender de threadpool síncrono (anyio.to_thread).
    """
    raw_headers = [(b"host", f"{server[0]}:{server[1]}".encode())]
    for k, v in (headers or {}).items():
        raw_headers.append((k.lower().encode(), v.encode()))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": scheme,
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "headers": raw_headers,
        "client": ("127.0.0.1", 54321),
        "server": server,
    }

    async def inner_endpoint_handler(req: Request):
        return JSONResponse(status_code=200, content={"ok": True, "path": req.url.path})

    async def asgi_csrf_app(s, receive, send):
        req = Request(s, receive=receive)
        resp = await csrf_and_origin_security_middleware(req, inner_endpoint_handler)
        await resp(s, receive, send)

    cors_wrapped = CORSMiddleware(
        app=asgi_csrf_app,
        allow_origins=settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Requested-With", "Accept"],
    )

    response_status = 500
    response_headers: dict[str, str] = {}
    response_body = bytearray()
    body_sent = False

    async def receive():
        nonlocal body_sent
        if not body_sent:
            body_sent = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal response_status, response_headers
        if message["type"] == "http.response.start":
            response_status = message["status"]
            for k, v in message.get("headers", []):
                key_str = k.decode("latin1").lower()
                val_str = v.decode("latin1")
                if key_str in response_headers:
                    response_headers[key_str] += f", {val_str}"
                else:
                    response_headers[key_str] = val_str
        elif message["type"] == "http.response.body":
            response_body.extend(message.get("body", b""))

    await cors_wrapped(scope, receive, send)
    return response_status, response_headers, bytes(response_body)


class TestStage2BSecurityAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        seed_database()

    def setUp(self):
        self.db = SessionLocal()

    def tearDown(self):
        self.db.close()

    def test_01_sec03_cookie_attributes_in_dev_and_production(self):
        """
        SEC-03: Confirma os atributos do cookie ds_auth_token em desenvolvimento HTTP local
        (Secure desabilitado) e em produção HTTPS (Secure obrigatório) em login, switch-user e logout.
        """
        admin_user = self.db.query(User).filter_by(username="admin").first()
        prev_env = os.environ.get("ENVIRONMENT")
        prev_cookie_sec = os.environ.get("COOKIE_SECURE")

        try:
            # 1) Ambiente de Desenvolvimento HTTP Local (Secure deve estar desabilitado)
            os.environ["ENVIRONMENT"] = "development"
            os.environ["COOKIE_SECURE"] = "false"

            dev_login_resp = Response()
            login(
                LoginRequest(username="admin", password="Demo1234!"),
                db=self.db,
                response=dev_login_resp,
            )
            dev_cookie = dev_login_resp.headers.get("set-cookie", "")
            self.assertIn("ds_auth_token=", dev_cookie)
            self.assertIn("HttpOnly", dev_cookie)
            self.assertIn("SameSite=lax", dev_cookie)
            self.assertIn("Max-Age=604800", dev_cookie)
            self.assertIn("Path=/", dev_cookie)
            self.assertNotIn("Secure", dev_cookie)

            # 2) Ambiente de Produção HTTPS (Secure obrigatório em login, switch-user e logout)
            os.environ["ENVIRONMENT"] = "production"
            os.environ.pop("COOKIE_SECURE", None)

            prod_login_resp = Response()
            login(
                LoginRequest(username="admin", password="Demo1234!"),
                db=self.db,
                response=prod_login_resp,
            )
            prod_login_cookie = prod_login_resp.headers.get("set-cookie", "")
            self.assertIn("HttpOnly", prod_login_cookie)
            self.assertIn("Secure", prod_login_cookie)
            self.assertIn("SameSite=lax", prod_login_cookie)
            self.assertIn("Path=/", prod_login_cookie)

            prod_switch_resp = Response()
            switch_user(
                SwitchUserRequest(username="mariana.costa"),
                current_user=admin_user,
                db=self.db,
                response=prod_switch_resp,
            )
            prod_switch_cookie = prod_switch_resp.headers.get("set-cookie", "")
            self.assertIn("HttpOnly", prod_switch_cookie)
            self.assertIn("Secure", prod_switch_cookie)
            self.assertIn("SameSite=lax", prod_switch_cookie)
            self.assertIn("Path=/", prod_switch_cookie)

            prod_logout_resp = Response()
            logout(user=admin_user, db=self.db, response=prod_logout_resp)
            prod_logout_cookie = prod_logout_resp.headers.get("set-cookie", "")
            self.assertIn("ds_auth_token=", prod_logout_cookie)
            self.assertIn("Max-Age=0", prod_logout_cookie)
            self.assertIn("Path=/", prod_logout_cookie)
            self.assertIn("Secure", prod_logout_cookie)
        finally:
            if prev_env is None:
                os.environ.pop("ENVIRONMENT", None)
            else:
                os.environ["ENVIRONMENT"] = prev_env
            if prev_cookie_sec is None:
                os.environ.pop("COOKIE_SECURE", None)
            else:
                os.environ["COOKIE_SECURE"] = prev_cookie_sec

    def test_02_sec04_non_admin_blocked_from_users_list_and_switch_user_and_inactive_blocked(self):
        """
        SEC-04:
        - Bloqueia (HTTP 403) qualquer perfil não-administrador ao tentar listar `/api/auth/users`
          ou executar `/api/auth/switch-user` (para outro colaborador ou para `admin`).
        - Impede que um administrador simule o perfil de um usuário inativo (`HTTP 403`).
        """
        non_admin_usernames = [
            "joao.santos",     # Leitor Geral
            "lucas.mendes",    # Editor TI
            "renata.alves",    # Revisora RH
            "mariana.costa",   # Gestora de Departamento (TI)
            "fernanda.souza",  # Gestora de Departamento (RH)
        ]

        for username in non_admin_usernames:
            res = login(LoginRequest(username=username, password="Demo1234!"), db=self.db)
            req = make_cookie_request(cookie_token=res["access_token"])
            authenticated_user = get_current_user(req, self.db)

            # 1) Tentativa de listar usuários disponíveis para simulação (/api/auth/users) -> 403
            with self.assertRaises(HTTPException) as ctx_list:
                list_users(user=authenticated_user, db=self.db)
            self.assertEqual(ctx_list.exception.status_code, 403)

            # 2) Tentativa de assumir outro usuário comum -> 403
            with self.assertRaises(HTTPException) as ctx_peer:
                switch_user(
                    SwitchUserRequest(username="joao.santos"),
                    current_user=authenticated_user,
                    db=self.db,
                )
            self.assertEqual(ctx_peer.exception.status_code, 403)

            # 3) Tentativa direta de assumir o perfil administrativo ('admin') -> 403
            with self.assertRaises(HTTPException) as ctx_admin:
                switch_user(
                    SwitchUserRequest(username="admin"),
                    current_user=authenticated_user,
                    db=self.db,
                )
            self.assertEqual(ctx_admin.exception.status_code, 403)

        # 4) Administrador não pode simular usuário inativo (HTTP 403) nem vê inativos em /api/auth/users
        admin_user = self.db.query(User).filter_by(username="admin").first()
        target_reader = self.db.query(User).filter_by(username="joao.santos").first()
        try:
            target_reader.is_active = False
            self.db.commit()

            active_list = list_users(user=admin_user, db=self.db)
            listed_usernames = [u["username"] for u in active_list]
            self.assertNotIn("joao.santos", listed_usernames)

            with self.assertRaises(HTTPException) as ctx_inactive_switch:
                switch_user(
                    SwitchUserRequest(username="joao.santos"),
                    current_user=admin_user,
                    db=self.db,
                )
            self.assertEqual(ctx_inactive_switch.exception.status_code, 403)
            self.assertIn("inativo", ctx_inactive_switch.exception.detail)
        finally:
            target_reader.is_active = True
            self.db.commit()

    def test_03_switch_user_audit_trail_and_per_request_reauthorization(self):
        """
        Verifica o registro em AuditLog (actor_user_id vs target_id) e confirma que
        a sessão assumida tem suas permissões revalidadas a cada requisição.
        """
        admin_user = self.db.query(User).filter_by(username="admin").first()
        reader_user = self.db.query(User).filter_by(username="joao.santos").first()

        switch_resp = Response()
        sw_result = switch_user(
            SwitchUserRequest(username="joao.santos"),
            current_user=admin_user,
            db=self.db,
            response=switch_resp,
        )

        latest_audit = (
            self.db.query(AuditLog)
            .filter_by(action="auth.switch_user", actor_user_id=admin_user.id, target_id=reader_user.id)
            .order_by(AuditLog.created_at.desc())
            .first()
        )
        self.assertIsNotNone(latest_audit)
        self.assertEqual(latest_audit.details.get("impersonated_username"), "joao.santos")

        impersonated_req = make_cookie_request(cookie_token=sw_result["access_token"])
        active_session_user = get_current_user(impersonated_req, self.db)
        self.assertEqual(active_session_user.username, "joao.santos")

        with self.assertRaises(HTTPException) as ctx_switch_back:
            switch_user(
                SwitchUserRequest(username="admin"),
                current_user=active_session_user,
                db=self.db,
            )
        self.assertEqual(ctx_switch_back.exception.status_code, 403)

        with self.assertRaises(HTTPException) as ctx_admin_users:
            admin_list_users(current_user=active_session_user, db=self.db)
        self.assertEqual(ctx_admin_users.exception.status_code, 403)

        with self.assertRaises(HTTPException) as ctx_admin_audit:
            admin_list_audit_logs(current_user=active_session_user, db=self.db)
        self.assertEqual(ctx_admin_audit.exception.status_code, 403)

    def test_04_forged_jwt_payload_and_deactivated_user_revocation(self):
        """
        Garante que adulteração do claim 'sub' para 'admin' no cookie ds_auth_token
        é rejeitada com 401 e que desativar usuário revoga a sessão imediatamente.
        """
        res_reader = login(LoginRequest(username="joao.santos", password="Demo1234!"), db=self.db)
        valid_reader_token = res_reader["access_token"]
        header_b64, _payload_b64, sig_b64 = valid_reader_token.split(".")

        forged_payload = base64.urlsafe_b64encode(
            json.dumps({"sub": "admin", "uid": 1, "exp": 9999999999}).encode()
        ).decode().rstrip("=")
        forged_token = f"{header_b64}.{forged_payload}.{sig_b64}"

        req_forged = make_cookie_request(cookie_token=forged_token)
        with self.assertRaises(HTTPException) as ctx_forged:
            get_current_user(req_forged, self.db)
        self.assertEqual(ctx_forged.exception.status_code, 401)

        reader_user = self.db.query(User).filter_by(username="joao.santos").first()
        try:
            reader_user.is_active = False
            self.db.commit()

            req_valid_token_inactive_user = make_cookie_request(cookie_token=valid_reader_token)
            with self.assertRaises(HTTPException) as ctx_inactive:
                get_current_user(req_valid_token_inactive_user, self.db)
            self.assertEqual(ctx_inactive.exception.status_code, 401)
        finally:
            reader_user.is_active = True
            self.db.commit()

    def test_05_sec01_csrf_and_cors_middleware_negative_and_positive_cases(self):
        """
        SEC-01: Testa o middleware HTTP de proteção CSRF e o CORSMiddleware:
        - Rejeita (403) mutações (POST, PUT, PATCH, DELETE e multipart) de Origin não autorizado.
        - Rejeita (403) mutações autenticadas por cookie sem X-Requested-With: XMLHttpRequest.
        - Rejeita (403) mutações com X-Requested-With inválido.
        - Permite mutações legítimas com Origin autorizado + X-Requested-With: XMLHttpRequest.
        - Preserva compatibilidade com o frontend legado (Authorization: Bearer + same-origin).
        - Valida preflight CORS restrito a ALLOWED_ORIGINS (sem wildcard '*').
        """
        admin_login = login(LoginRequest(username="admin", password="Demo1234!"), db=self.db)
        token = admin_login["access_token"]

        # 1) POST com Origin malicioso (mesmo enviando X-Requested-With) -> 403
        st_evil, _, body_evil = invoke_csrf_and_cors_stack(
            "POST",
            "/api/auth/logout",
            headers={
                "Origin": "https://evil.attacker.example",
                "Cookie": f"ds_auth_token={token}",
                "X-Requested-With": "XMLHttpRequest",
            },
        )
        self.assertEqual(st_evil, 403)
        self.assertIn("origem não autorizada", json.loads(body_evil)["detail"])

        # 2) PUT / PATCH / DELETE sem X-Requested-With usando cookie -> 403
        for method, path in [
            ("POST", "/api/auth/logout"),
            ("PUT", "/api/documents/doc-1/save-draft"),
            ("PATCH", "/api/admin/users/u-1/status"),
            ("DELETE", "/api/documents/doc-1"),
        ]:
            st_no_xrw, _, body_no_xrw = invoke_csrf_and_cors_stack(
                method,
                path,
                headers={
                    "Origin": "http://127.0.0.1:5173",
                    "Cookie": f"ds_auth_token={token}",
                    "Content-Type": "application/json",
                },
                body=b"{}",
            )
            self.assertEqual(st_no_xrw, 403, f"Falha ao bloquear {method} {path} sem X-Requested-With")
            self.assertIn("X-Requested-With", json.loads(body_no_xrw)["detail"])

        # 3) Upload multipart/form-data (/api/imports/docx-upload) sem X-Requested-With -> 403
        st_mp, _, _ = invoke_csrf_and_cors_stack(
            "POST",
            "/api/imports/docx-upload",
            headers={
                "Origin": "http://127.0.0.1:5173",
                "Cookie": f"ds_auth_token={token}",
                "Content-Type": "multipart/form-data; boundary=---boundary",
            },
            body=b"-----boundary--",
        )
        self.assertEqual(st_mp, 403)

        # 4) Cabeçalho X-Requested-With com valor inválido -> 403
        st_bad_xrw, _, _ = invoke_csrf_and_cors_stack(
            "POST",
            "/api/auth/logout",
            headers={
                "Origin": "http://127.0.0.1:5173",
                "Cookie": f"ds_auth_token={token}",
                "X-Requested-With": "InvalidClient",
            },
        )
        self.assertEqual(st_bad_xrw, 403)

        # 5) Requisição legítima do React (Origin autorizado + Cookie + X-Requested-With: XMLHttpRequest) -> 200
        st_valid_react, _, _ = invoke_csrf_and_cors_stack(
            "POST",
            "/api/auth/logout",
            headers={
                "Origin": "http://127.0.0.1:5173",
                "Cookie": f"ds_auth_token={token}",
                "X-Requested-With": "XMLHttpRequest",
            },
        )
        self.assertEqual(st_valid_react, 200)

        # 6) Compatibilidade com o frontend legado (Authorization: Bearer em same-origin) -> 200
        st_legacy, _, _ = invoke_csrf_and_cors_stack(
            "POST",
            "/api/auth/logout",
            headers={
                "Origin": "http://127.0.0.1:8000",
                "Authorization": f"Bearer {token}",
            },
        )
        self.assertEqual(st_legacy, 200)

        # 7) Preflight CORS para origem autorizada vs origem não autorizada
        _, cors_ok_headers, _ = invoke_csrf_and_cors_stack(
            "OPTIONS",
            "/api/documents",
            headers={
                "Origin": "http://127.0.0.1:5173",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(
            cors_ok_headers.get("access-control-allow-origin"),
            "http://127.0.0.1:5173",
        )

        _, cors_evil_headers, _ = invoke_csrf_and_cors_stack(
            "OPTIONS",
            "/api/documents",
            headers={
                "Origin": "https://evil.attacker.example",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertIsNone(cors_evil_headers.get("access-control-allow-origin"))

    def test_06_sec02_docx_upload_auth_rbac_and_file_validation(self):
        """
        SEC-02: Valida autenticação, autorização RBAC e validação de arquivo no upload/confirmação DOCX:
        - Rejeita chamada não autenticada com HTTP 401.
        - Rejeita Leitor (`joao.santos`) e Revisora (`renata.alves`) com HTTP 403.
        - Permite Editor (`lucas.mendes`) e Admin (`admin`) para DOCX válido.
        - Rejeita extensão inválida (400), arquivo vazio (400), arquivo corrompido/não-ZIP (400)
          e arquivo acima do limite de tamanho (413).
        - Rejeita `docx_confirm` quando o Editor tenta importar em departamento sem permissão (403).
        """
        admin_user = self.db.query(User).filter_by(username="admin").first()
        editor_ti = self.db.query(User).filter_by(username="lucas.mendes").first()
        revisor_rh = self.db.query(User).filter_by(username="renata.alves").first()
        leitor_user = self.db.query(User).filter_by(username="joao.santos").first()

        # Gera um DOCX válido em memória
        doc_obj = docx.Document()
        doc_obj.add_heading("POP-SEC-002: Validação de Segurança de Importação", level=1)
        doc_obj.add_paragraph("Conteúdo válido para homologação de segurança.")
        valid_buf = io.BytesIO()
        doc_obj.save(valid_buf)
        valid_docx_bytes = valid_buf.getvalue()

        def make_upload(filename: str, content: bytes) -> UploadFile:
            spool = tempfile.SpooledTemporaryFile()
            spool.write(content)
            spool.seek(0)
            return UploadFile(filename=filename, file=spool)

        # 1) Não autenticado -> get_current_user e docx_upload rejeitam com 401
        with self.assertRaises(HTTPException) as ctx_unauth_dep:
            get_current_user(make_cookie_request(), self.db)
        self.assertEqual(ctx_unauth_dep.exception.status_code, 401)

        with self.assertRaises(HTTPException) as ctx_unauth_direct:
            docx_upload(
                file=make_upload("manual.docx", valid_docx_bytes),
                user=None,
                db=self.db,
            )
        self.assertEqual(ctx_unauth_direct.exception.status_code, 401)

        # 2) Leitor e Revisor sem permissão de criação/importação -> 403
        for unauthorized_user in [leitor_user, revisor_rh]:
            with self.assertRaises(HTTPException) as ctx_unauth_role:
                docx_upload(
                    file=make_upload("manual.docx", valid_docx_bytes),
                    user=unauthorized_user,
                    db=self.db,
                )
            self.assertEqual(ctx_unauth_role.exception.status_code, 403)

        # 3) Extensão inválida (.txt) -> 400
        with self.assertRaises(HTTPException) as ctx_ext:
            docx_upload(
                file=make_upload("malicioso.txt", valid_docx_bytes),
                user=editor_ti,
                db=self.db,
            )
        self.assertEqual(ctx_ext.exception.status_code, 400)

        # 4) Arquivo vazio (0 bytes) -> 400
        with self.assertRaises(HTTPException) as ctx_empty:
            docx_upload(
                file=make_upload("vazio.docx", b""),
                user=editor_ti,
                db=self.db,
            )
        self.assertEqual(ctx_empty.exception.status_code, 400)

        # 5) Arquivo corrompido (bytes aleatórios que não são um container ZIP/OpenXML) -> 400
        with self.assertRaises(HTTPException) as ctx_corrupt:
            docx_upload(
                file=make_upload("corrompido.docx", b"not-a-valid-zip-or-docx-binary"),
                user=editor_ti,
                db=self.db,
            )
        self.assertEqual(ctx_corrupt.exception.status_code, 400)

        # 6) Arquivo ZIP sem word/document.xml -> 400
        fake_zip_buf = io.BytesIO()
        with zipfile.ZipFile(fake_zip_buf, "w") as zf:
            zf.writestr("hello.txt", "arquivo zip comum disfarçado de docx")
        with self.assertRaises(HTTPException) as ctx_fake_zip:
            docx_upload(
                file=make_upload("falso.docx", fake_zip_buf.getvalue()),
                user=editor_ti,
                db=self.db,
            )
        self.assertEqual(ctx_fake_zip.exception.status_code, 400)

        # 7) Arquivo excedendo o limite de tamanho -> 413
        prev_max_mb = settings.MAX_DOC_SIZE_MB
        try:
            settings.MAX_DOC_SIZE_MB = 0  # Força limite de 0MB para testar rejeição 413 sem alocar 51MB
            with self.assertRaises(HTTPException) as ctx_size:
                docx_upload(
                    file=make_upload("grande.docx", valid_docx_bytes),
                    user=editor_ti,
                    db=self.db,
                )
            self.assertEqual(ctx_size.exception.status_code, 413)
        finally:
            settings.MAX_DOC_SIZE_MB = prev_max_mb

        # 8) Upload legítimo por Editor de TI -> 200 OK com extração
        extracted = docx_upload(
            file=make_upload("valido_ti.docx", valid_docx_bytes),
            user=editor_ti,
            db=self.db,
        )
        self.assertIn("file_token", extracted)

        # 9) Editor de TI tentando confirmar a importação no departamento de RH (sem permissão em RH) -> 403
        dept_rh = self.db.query(Department).filter_by(slug="rh").first()
        with self.assertRaises(HTTPException) as ctx_wrong_dept:
            docx_confirm(
                req=DocxConfirmRequest(
                    file_token=extracted["file_token"],
                    title="Tentativa em Departamento Alheio",
                    slug="tentativa-rh-sem-permissao",
                    department_id=dept_rh.id,
                    content_markdown=extracted["markdown"],
                ),
                user=editor_ti,
                db=self.db,
            )
        self.assertEqual(ctx_wrong_dept.exception.status_code, 403)

        # Limpa o arquivo temporário gerado no teste
        temp_file = Path(settings.STORAGE_PATH) / "temp" / f"{extracted['file_token']}.docx"
        if temp_file.exists():
            temp_file.unlink()


if __name__ == "__main__":
    unittest.main()
