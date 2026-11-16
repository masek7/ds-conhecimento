import os
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import engine, Base
from app.api import api_router
from app.seed import seed_database

# Valida configurações críticas e inicializa banco/seed conforme ambiente
if os.environ.get("TESTING") != "1":
    settings.validate_production_settings()
    try:
        Base.metadata.create_all(bind=engine)
        if settings.ENVIRONMENT not in ("production", "prod") or os.getenv("AUTO_SEED_IN_PROD") == "1":
            seed_database(force=False)
    except Exception as e:
        print(f"Aviso durante inicialização do banco: {e}")

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Sistema interno para centralização, edição e gestão de manuais e procedimentos corporativos."
)

MUTATION_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _get_allowed_origins_set() -> set[str]:
    env_raw = os.getenv("ALLOWED_ORIGINS", "").strip()
    if env_raw:
        origins = {o.strip().rstrip("/") for o in env_raw.split(",") if o.strip()}
    else:
        origins = {o.rstrip("/") for o in settings.ALLOWED_ORIGINS}
    return origins


@app.middleware("http")
async def csrf_and_origin_security_middleware(request: Request, call_next):
    """
    SEC-01: Barreira Anti-CSRF e validação estrita de Origin para todas as mutações
    (POST, PUT, PATCH, DELETE) nos endpoints /api/*, incluindo uploads multipart/form-data.

    Regras aplicadas:
    1. Quando o cabeçalho `Origin` está presente, deve pertencer a `ALLOWED_ORIGINS`
       (ou coincidir com o próprio `scheme://host` da requisição same-origin).
       Origens não autorizadas são rejeitadas com HTTP 403.
    2. Quando o cabeçalho `X-Requested-With` está presente, seu valor deve ser
       estritamente `XMLHttpRequest` (case-insensitive).
    3. Toda mutação em `/api/*` deve enviar `X-Requested-With: XMLHttpRequest`.
       Para preservar compatibilidade durante a coexistência com o frontend legado
       (`/static/app.js`), aceita-se também mutação autenticada via cabeçalho
       explícito `Authorization: Bearer <token>` (imune a CSRF por exigir preflight CORS)
       ou login JSON same-origin do legado (`/api/auth/login` sem cookie prévio).
    """
    method = request.method.upper()
    path = request.url.path

    if method in MUTATION_METHODS and path.startswith("/api/"):
        allowed_origins = _get_allowed_origins_set()

        # 1. Validação estrita de Origin quando presente
        origin = request.headers.get("origin")
        if origin:
            normalized_origin = origin.strip().rstrip("/")
            request_host_origin = f"{request.url.scheme}://{request.url.netloc}".rstrip("/")
            if (
                normalized_origin == "null"
                or (
                    normalized_origin not in allowed_origins
                    and normalized_origin != request_host_origin
                )
            ):
                return JSONResponse(
                    status_code=403,
                    content={
                        "detail": "Bloqueio CSRF: origem não autorizada para operação de mutação."
                    },
                )

        # 2. Validação do cabeçalho anti-CSRF X-Requested-With
        x_requested_with = request.headers.get("x-requested-with")
        if x_requested_with is not None:
            if x_requested_with.strip().lower() != "xmlhttprequest":
                return JSONResponse(
                    status_code=403,
                    content={
                        "detail": "Bloqueio CSRF: valor inválido para o cabeçalho X-Requested-With."
                    },
                )
        else:
            # Sem X-Requested-With: verifica se é chamada legítima do frontend legado com Bearer token
            auth_header = request.headers.get("authorization", "")
            has_bearer_token = auth_header.startswith("Bearer ") and len(auth_header) > 7
            content_type = request.headers.get("content-type", "").lower()
            is_legacy_json_login = (
                path == "/api/auth/login"
                and "application/json" in content_type
                and "ds_auth_token" not in request.cookies
            )

            if not (has_bearer_token or is_legacy_json_login):
                return JSONResponse(
                    status_code=403,
                    content={
                        "detail": "Bloqueio CSRF: cabeçalho X-Requested-With: XMLHttpRequest obrigatório em operações de mutação."
                    },
                )

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With", "Accept"],
)

app.include_router(api_router)

# Servir frontend estático legado (/static/index.html permanece intacto para coexistência)
STATIC_DIR = Path(__file__).parent / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Diretório do build do novo frontend React + TypeScript + Vite (frontend/dist)
FRONTEND_DIST_DIR = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


@app.get("/{full_path:path}")
def serve_spa_or_static(full_path: str):
    """
    Entrega o bundle do novo frontend React (frontend/dist) no servidor FastAPI:
    - Rotas /api/*, /assets/* e /static/* inexistentes retornam HTTP 404 estrito (nunca entregam index.html).
    - Arquivos estáticos existentes em frontend/dist (ex: /assets/*, /brand/*) são entregues diretamente.
    - Rotas de navegação da SPA (/, /login, /departments/*, /documents/*, /governance) entregam frontend/dist/index.html.
    - Fallback para STATIC_DIR/index.html apenas caso frontend/dist ainda não tenha sido compilado.
    """
    normalized = full_path.strip("/")

    if normalized.startswith(("api/", "static/")) or normalized in ("api", "static"):
        return JSONResponse(status_code=404, content={"detail": "Recurso não encontrado."})

    if FRONTEND_DIST_DIR.exists():
        if normalized:
            candidate = (FRONTEND_DIST_DIR / normalized).resolve()
            if candidate.is_file() and str(candidate).startswith(str(FRONTEND_DIST_DIR.resolve())):
                return FileResponse(candidate)
            if normalized.startswith("assets/"):
                return JSONResponse(status_code=404, content={"detail": "Asset não encontrado."})

        react_index = FRONTEND_DIST_DIR / "index.html"
        if react_index.exists():
            return FileResponse(react_index)

    if normalized.startswith("assets/"):
        return JSONResponse(status_code=404, content={"detail": "Asset não encontrado."})

    index_file = STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {"message": "Bem-vindo ao Sistema de Manuais e Procedimentos. Arquivo frontend estático inicializando..."}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
