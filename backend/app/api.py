from typing import Optional, List
from datetime import datetime, timedelta, timezone
import io
import mimetypes
import os
import re
import shutil
import time
import uuid
import zipfile
from collections import defaultdict
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File, Form
from fastapi.responses import FileResponse, JSONResponse, Response
from PIL import Image
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, text

from app.core.config import settings
from app.core.database import get_db
from app.core.security import verify_password, create_access_token, decode_access_token
from app.models.entities import (
    User, Department, Category, Document, DocumentVersion, DocumentDraft,
    Comment, Tag, AuditLog, DocumentPermission, UserRoleAssignment, Role, Media,
    DocumentLock, DocumentEditQueue, DocumentViewer, document_tags,
)
from app.modules.permissions.service import check_document_access, get_user_effective_permissions
from app.modules.importer.service import (
    extract_docx_content, calculate_sha256, slugify,
    STORAGE_TEMP_DIR, STORAGE_ORIGINALS_DIR, STORAGE_MEDIA_DIR
)
from app.modules.export.pdf_service import generate_document_pdf
from app.modules.search.service import search_documents
from app.modules.admin.service import (
    AdminCreateUserRequest, AdminUpdateUserRequest, AdminUserStatusRequest,
    AdminDepartmentCreateRequest, AdminDepartmentUpdateRequest,
    AdminCategoryCreateRequest, AdminCategoryUpdateRequest,
    require_admin, get_all_users_for_admin, create_user_by_admin,
    update_user_by_admin, toggle_user_active_status, list_audit_trail,
    generate_audit_csv_export,
    list_departments_for_admin, create_department_by_admin, update_department_by_admin,
    list_categories_for_admin, create_category_by_admin, update_category_by_admin,
    delete_category_by_admin,
)

api_router = APIRouter(prefix="/api")

IMPORT_AUTHORIZED_ROLES = {"Administrador", "Gestor de Departamento", "Editor"}


def is_cookie_secure_enabled() -> bool:
    """
    SEC-03: Determina dinamicamente se o atributo `Secure` deve ser aplicado ao cookie `ds_auth_token`.
    - Em produção HTTPS (`ENVIRONMENT=production` ou `COOKIE_SECURE=true`): `Secure=True`.
    - Em desenvolvimento local HTTP (`ENVIRONMENT=development` e `COOKIE_SECURE=false`): `Secure=False`.
    """
    raw_cookie_secure = os.getenv("COOKIE_SECURE")
    if raw_cookie_secure is not None and raw_cookie_secure.strip() != "":
        return raw_cookie_secure.strip().lower() in ("1", "true", "yes")
    env_mode = os.getenv("ENVIRONMENT", settings.ENVIRONMENT).strip().lower()
    if env_mode in ("production", "prod"):
        return True
    return bool(settings.COOKIE_SECURE)


def set_auth_cookie(response: Optional[Response], token: str) -> None:
    if response is None:
        return
    response.set_cookie(
        key="ds_auth_token",
        value=token,
        httponly=True,
        secure=is_cookie_secure_enabled(),
        samesite="lax",
        path="/",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def clear_auth_cookie(response: Optional[Response]) -> None:
    if response is None:
        return
    response.delete_cookie(
        key="ds_auth_token",
        path="/",
        secure=is_cookie_secure_enabled(),
        httponly=True,
        samesite="lax",
    )


def can_user_import_documents(
    user: User, db: Session, department_id: Optional[str] = None
) -> bool:
    """
    SEC-02: Verifica se o colaborador autenticado possui permissão de criação/importação documental
    (Administrador Global, Gestor de Departamento ou Editor).
    """
    perms = get_user_effective_permissions(user, db)
    if perms["is_admin"]:
        return True

    has_global_import_role = any(
        r in IMPORT_AUTHORIZED_ROLES for r in perms.get("global_roles", [])
    )
    if has_global_import_role:
        if department_id is None:
            return True
        if not user.departments or any(m.department_id == department_id for m in user.departments):
            return True

    dept_roles_map = perms.get("department_roles", {})
    if department_id is not None:
        roles_in_dept = dept_roles_map.get(department_id, [])
        return any(r in IMPORT_AUTHORIZED_ROLES for r in roles_in_dept)

    return any(
        any(r in IMPORT_AUTHORIZED_ROLES for r in roles)
        for roles in dept_roles_map.values()
    )

def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    auth_header = request.headers.get("Authorization")
    token = None
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()

    if not token:
        token = request.cookies.get("ds_auth_token")

    if token:
        payload = decode_access_token(token)
        if payload and "sub" in payload:
            user = db.query(User).filter_by(username=payload["sub"], is_active=True).first()
            if user:
                return user

    raise HTTPException(
        status_code=401,
        detail="Sessão não autenticada. Faça login para continuar.",
        headers={"WWW-Authenticate": "Bearer"},
    )

# Schemas
class LoginRequest(BaseModel):
    username: str
    password: str

class SwitchUserRequest(BaseModel):
    username: str

class CreateDocumentRequest(BaseModel):
    title: str
    slug: str
    description: Optional[str] = None
    department_id: str
    category_id: Optional[str] = None
    content_markdown: str
    tags: Optional[List[str]] = []

class SaveDraftRequest(BaseModel):
    title: Optional[str] = None
    content_markdown: str
    change_summary: Optional[str] = "Alteração de rascunho"
    expected_version: Optional[int] = None


class CreateOrUpdateDraftRequest(BaseModel):
    title: Optional[str] = None
    content_markdown: str
    change_summary: Optional[str] = None
    base_version_number: Optional[int] = None
    status: Optional[str] = "draft"


class RebaseDraftRequest(BaseModel):
    use_latest_content: bool = True
    content_markdown: Optional[str] = None
    title: Optional[str] = None

class TransitionRequest(BaseModel):
    target_status: str  # draft, published, archived


class UpdateDocumentClassificationRequest(BaseModel):
    department_id: str
    category_id: Optional[str] = None

class AddCommentRequest(BaseModel):
    body: str
    version_id: Optional[str] = None
    anchor_data: Optional[dict] = None

class DocxImportRequest(BaseModel):
    filename: str
    content_sample: str

class DocxConfirmRequest(BaseModel):
    file_token: str
    title: str
    slug: str
    department_id: str
    category_id: Optional[str] = None
    content_markdown: str
    change_summary: Optional[str] = "Importação do acervo original em DOCX"
    tags: Optional[List[str]] = []

# 1. Autenticação e Perfis
@api_router.get("/health")
def health_check(db: Session = Depends(get_db)):
    """
    Endpoint de verificação de integridade operacional (Healthcheck) para Docker, Kubernetes e monitoramento.
    """
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse(
            status_code=503,
            content={
                "status": "degraded",
                "service": "ds-conhecimento",
                "database": "unhealthy",
            },
        )

    return {
        "status": "healthy",
        "service": "ds-conhecimento",
        "database": "connected",
    }

_LOGIN_ATTEMPTS: dict[str, list[float]] = defaultdict(list)
LOGIN_RATE_LIMIT_MAX = 10
LOGIN_IP_RATE_LIMIT_MAX = 30
LOGIN_RATE_LIMIT_WINDOW_SEC = 300


def _get_client_ip(request: Optional[Request]) -> str:
    return request.client.host if request and request.client else "local"


def _get_login_rate_key(request: Optional[Request], identifier: str) -> str:
    client_ip = _get_client_ip(request)
    return f"{client_ip}:{identifier.strip().lower()}"


def _get_login_ip_rate_key(client_ip: str) -> str:
    return f"__ip__:{client_ip}"


def _prune_login_attempts(now: float) -> None:
    stale_keys = []
    for k, timestamps in _LOGIN_ATTEMPTS.items():
        recent = [ts for ts in timestamps if now - ts < LOGIN_RATE_LIMIT_WINDOW_SEC]
        if recent:
            _LOGIN_ATTEMPTS[k] = recent
        else:
            stale_keys.append(k)
    for k in stale_keys:
        _LOGIN_ATTEMPTS.pop(k, None)


def _check_login_rate_limit(key: str, client_ip: Optional[str] = None) -> None:
    now = time.time()
    _prune_login_attempts(now)
    if len(_LOGIN_ATTEMPTS.get(key, [])) >= LOGIN_RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=429,
            detail="Muitas tentativas de login falhas. Aguarde alguns minutos e tente novamente.",
        )
    if client_ip is not None:
        ip_key = _get_login_ip_rate_key(client_ip)
        if len(_LOGIN_ATTEMPTS.get(ip_key, [])) >= LOGIN_IP_RATE_LIMIT_MAX:
            raise HTTPException(
                status_code=429,
                detail="Muitas tentativas de login falhas a partir deste endereço. Aguarde alguns minutos e tente novamente.",
            )


def _record_login_failure(key: str, client_ip: Optional[str] = None) -> None:
    now = time.time()
    _LOGIN_ATTEMPTS[key].append(now)
    if client_ip is not None:
        _LOGIN_ATTEMPTS[_get_login_ip_rate_key(client_ip)].append(now)


@api_router.post("/auth/login")
def login(
    req: LoginRequest,
    db: Session = Depends(get_db),
    response: Response = None,
    request: Request = None,
):
    identifier = req.username.strip().lower()
    client_ip = _get_client_ip(request)
    rate_key = _get_login_rate_key(request, identifier)
    _check_login_rate_limit(rate_key, client_ip=client_ip)

    user = db.query(User).filter(
        or_(func.lower(User.username) == identifier, func.lower(User.email) == identifier)
    ).first()

    if not user or not verify_password(req.password, user.password_hash):
        _record_login_failure(rate_key, client_ip=client_ip)
        raise HTTPException(
            status_code=401,
            detail="Credenciais inválidas. Verifique usuário/e-mail e senha corporativa."
        )

    _LOGIN_ATTEMPTS.pop(rate_key, None)

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Acesso bloqueado. Conta inativa junto à governança corporativa."
        )

    token = create_access_token({"sub": user.username, "uid": user.id})
    perms = get_user_effective_permissions(user, db)
    user_depts = [m.department.name for m in user.departments if m.department]

    set_auth_cookie(response, token)

    # Auditoria de login resiliente
    try:
        audit = AuditLog(
            action="auth.login",
            target_type="User",
            target_id=user.id,
            actor_user_id=user.id,
            details={"username": user.username, "display_name": user.display_name}
        )
        db.add(audit)
        db.commit()
    except Exception:
        db.rollback()

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "username": user.username,
            "display_name": user.display_name,
            "email": user.email,
            "departments": user_depts,
            "is_admin": perms["is_admin"],
            "global_roles": perms["global_roles"],
            "department_roles": perms["department_roles"]
        }
    }

@api_router.post("/auth/logout")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db), response: Response = None):
    try:
        audit = AuditLog(
            action="auth.logout",
            target_type="User",
            target_id=user.id,
            actor_user_id=user.id,
            details={"username": user.username}
        )
        db.add(audit)
        db.commit()
    except Exception:
        db.rollback()

    clear_auth_cookie(response)

    return {"message": "Sessão encerrada com sucesso."}

@api_router.get("/auth/current-user")
def current_user_info(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    perms = get_user_effective_permissions(user, db)
    user_depts = [m.department.name for m in user.departments if m.department]
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "email": user.email,
        "departments": user_depts,
        "is_admin": perms["is_admin"],
        "global_roles": perms["global_roles"],
        "department_roles": perms["department_roles"]
    }

@api_router.get("/auth/users")
def list_users(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    SEC-04: Lista perfis ativos para simulação de papel.
    Exige autorização administrativa no backend (HTTP 403 para perfis comuns).
    """
    caller_perms = get_user_effective_permissions(user, db)
    if not caller_perms["is_admin"]:
        raise HTTPException(
            status_code=403,
            detail="Apenas administradores podem listar os perfis disponíveis para simulação.",
        )

    users = db.query(User).filter_by(is_active=True).all()
    results = []
    for u in users:
        perms = get_user_effective_permissions(u, db)
        results.append({
            "username": u.username,
            "display_name": u.display_name,
            "email": u.email,
            "is_current": u.username == user.username,
            "global_roles": perms["global_roles"],
            "departments": [m.department.name for m in u.departments if m.department]
        })
    return results

@api_router.post("/auth/switch-user")
def switch_user(req: SwitchUserRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db), response: Response = None):
    perms = get_user_effective_permissions(current_user, db)
    if not perms["is_admin"]:
        raise HTTPException(status_code=403, detail="Apenas administradores podem simular outros perfis.")

    target_user = db.query(User).filter_by(username=req.username).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado.")
    if not target_user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Não é permitido simular o perfil de um usuário inativo.",
        )

    new_token = create_access_token({"sub": target_user.username, "uid": target_user.id})
    target_perms = get_user_effective_permissions(target_user, db)
    user_depts = [m.department.name for m in target_user.departments if m.department]

    set_auth_cookie(response, new_token)

    try:
        audit = AuditLog(
            action="auth.switch_user",
            target_type="User",
            target_id=target_user.id,
            actor_user_id=current_user.id,
            details={"impersonated_username": target_user.username}
        )
        db.add(audit)
        db.commit()
    except Exception:
        db.rollback()

    return {
        "access_token": new_token,
        "token_type": "bearer",
        "message": f"Perfil alternado para {target_user.display_name}",
        "user": {
            "id": target_user.id,
            "username": target_user.username,
            "display_name": target_user.display_name,
            "email": target_user.email,
            "departments": user_depts,
            "is_admin": target_perms["is_admin"],
            "global_roles": target_perms["global_roles"],
            "department_roles": target_perms["department_roles"]
        }
    }

# 2. Departamentos e Categorias
@api_router.get("/departments")
def list_departments(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    perms_info = get_user_effective_permissions(user, db)
    is_admin = perms_info["is_admin"]
    user_dept_ids = [m.department_id for m in user.departments]
    dept_roles = perms_info["department_roles"]

    depts = db.query(Department).filter_by(is_active=True).all()
    results = []
    for d in depts:
        has_dept_perm = (
            is_admin or
            d.id in dept_roles or
            d.id in user_dept_ids
        )
        all_docs = db.query(Document).filter_by(department_id=d.id).all()
        accessible_docs = [doc for doc in all_docs if check_document_access(user, doc, "view", db)]

        # Filtra departamentos onde o usuário não tem nenhuma permissão atribuída nem documentos acessíveis
        if not has_dept_perm and len(accessible_docs) == 0:
            continue

        results.append({
            "id": d.id,
            "name": d.name,
            "slug": d.slug,
            "description": d.description,
            "document_count": len(accessible_docs),
            "total_documents": len(all_docs)
        })
    return results

@api_router.get("/navigation/tree")
def get_navigation_tree(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """
    Retorna a árvore hierárquica em cascata (Departamento -> Sistema/Categoria -> Documentos)
    estritamente filtrada pelas permissões do usuário logado.
    """
    perms_info = get_user_effective_permissions(user, db)
    is_admin = perms_info["is_admin"]
    user_dept_ids = [m.department_id for m in user.departments]
    dept_roles = perms_info["department_roles"]

    depts = db.query(Department).filter_by(is_active=True).order_by(Department.name).all()
    tree = []

    for d in depts:
        has_dept_perm = (
            is_admin or
            d.id in dept_roles or
            d.id in user_dept_ids
        )
        all_docs = db.query(Document).filter_by(department_id=d.id).all()
        accessible_docs = [doc for doc in all_docs if check_document_access(user, doc, "view", db)]

        if not has_dept_perm and len(accessible_docs) == 0:
            continue

        # Categorias vinculadas a este departamento (ou globais)
        categories = db.query(Category).filter(
            or_(Category.department_id == d.id, Category.department_id.is_(None))
        ).order_by(Category.name).all()

        cat_nodes = []
        uncategorized_docs = [doc for doc in accessible_docs if not doc.category_id]

        for c in categories:
            cat_docs = [doc for doc in accessible_docs if doc.category_id == c.id]
            # Se for categoria global e não tiver documentos neste departamento, não exibe sob este departamento
            if c.department_id is None and len(cat_docs) == 0:
                continue

            doc_items = []
            for doc in cat_docs:
                ver_num = "v1"
                if doc.published_version_id:
                    pv = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
                    if pv:
                        ver_num = f"v{pv.version_number}"
                else:
                    lv = db.query(DocumentVersion).filter_by(document_id=doc.id).order_by(DocumentVersion.version_number.desc()).first()
                    if lv:
                        ver_num = f"v{lv.version_number}"

                doc_items.append({
                    "id": doc.id,
                    "title": doc.title,
                    "slug": doc.slug,
                    "status": doc.status,
                    "version": ver_num,
                    "department_slug": d.slug
                })

            # Inclui categoria se ela tiver documentos ou se o usuário tiver papel de gestão/edição no departamento
            if len(doc_items) > 0 or has_dept_perm:
                cat_nodes.append({
                    "id": c.id,
                    "name": c.name,
                    "slug": c.slug,
                    "is_global": c.department_id is None,
                    "document_count": len(doc_items),
                    "documents": doc_items
                })

        if uncategorized_docs:
            uncategorized_items = []
            for doc in uncategorized_docs:
                ver_num = "v1"
                if doc.published_version_id:
                    pv = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
                    if pv:
                        ver_num = f"v{pv.version_number}"
                else:
                    lv = (
                        db.query(DocumentVersion)
                        .filter_by(document_id=doc.id)
                        .order_by(DocumentVersion.version_number.desc())
                        .first()
                    )
                    if lv:
                        ver_num = f"v{lv.version_number}"

                uncategorized_items.append({
                    "id": doc.id,
                    "title": doc.title,
                    "slug": doc.slug,
                    "status": doc.status,
                    "version": ver_num,
                    "department_slug": d.slug,
                })

            cat_nodes.append({
                "id": "uncategorized",
                "name": "Outros Procedimentos",
                "slug": "outros",
                "is_global": False,
                "document_count": len(uncategorized_docs),
                "documents": uncategorized_items,
            })

        tree.append({
            "id": d.id,
            "name": d.name,
            "slug": d.slug,
            "document_count": len(accessible_docs),
            "categories": cat_nodes
        })

    return tree

@api_router.get("/categories")
def list_categories(
    dept_slug: Optional[str] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Category)
    if dept_slug:
        dept = db.query(Department).filter_by(slug=dept_slug).first()
        if not dept:
            return []
        query = query.filter(or_(Category.department_id == dept.id, Category.department_id.is_(None)))
    cats = query.all()
    return [{
        "id": c.id,
        "name": c.name,
        "slug": c.slug,
        "is_global": c.department_id is None,
        "department_id": c.department_id,
        "department_name": c.department.name if c.department else "Global"
    } for c in cats]

# 3. Busca Global e Filtragem Avançada (Fase 5)
@api_router.get("/search")
def global_search(
    q: Optional[str] = Query(default="", description="Termo de pesquisa"),
    dept: Optional[str] = Query(default=None, description="Slug do departamento"),
    cat: Optional[str] = Query(default=None, description="Slug da categoria"),
    tag: Optional[str] = Query(default=None, description="Nome da tag"),
    status: Optional[str] = Query(default=None, description="Status do documento"),
    limit: int = Query(default=20, ge=1, le=50, description="Limite de resultados"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Busca textual global ponderada por relevância e protegida por RBAC."""
    return search_documents(
        query_str=q,
        dept_slug=dept,
        cat_slug=cat,
        tag_name=tag,
        status=status,
        user=user,
        db=db,
        limit=limit
    )

# 4. Documentos
@api_router.get("/documents")
def list_documents(
    dept: Optional[str] = None,
    cat: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(Document)
    resolved_dept = None
    if dept:
        resolved_dept = db.query(Department).filter_by(slug=dept).first()
        if not resolved_dept:
            return []
        query = query.filter(Document.department_id == resolved_dept.id)
    if cat:
        cat_query = db.query(Category.id).filter(Category.slug == cat)
        if resolved_dept is not None:
            cat_query = cat_query.filter(
                or_(Category.department_id == resolved_dept.id, Category.department_id.is_(None))
            )
        matching_cat_ids = [row[0] for row in cat_query.all()]
        if not matching_cat_ids:
            return []
        query = query.filter(Document.category_id.in_(matching_cat_ids))
    if status:
        if status == "draft":
            draft_doc_ids = [
                row[0]
                for row in db.query(DocumentDraft.document_id)
                .filter(DocumentDraft.status == "draft")
                .distinct()
                .all()
            ]
            if draft_doc_ids:
                query = query.filter(
                    or_(Document.status == "draft", Document.id.in_(draft_doc_ids))
                )
            else:
                query = query.filter(Document.status == "draft")
        else:
            query = query.filter(Document.status == status)

    all_docs = query.order_by(Document.updated_at.desc()).all()

    # Aplicação da regra estrita de autorização no backend
    filtered = []
    for doc in all_docs:
        if not check_document_access(user, doc, "view", db):
            continue

        if search:
            s_lower = search.lower()
            in_title = s_lower in doc.title.lower()
            in_desc = doc.description and s_lower in doc.description.lower()
            in_tags = any(s_lower in t.name.lower() for t in doc.tags)
            if not (in_title or in_desc or in_tags):
                continue

        # Última versão publicada ou mais recente
        pub_ver = None
        if doc.published_version_id:
            pub_ver = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
        latest_ver = db.query(DocumentVersion).filter_by(document_id=doc.id).order_by(DocumentVersion.version_number.desc()).first()
        doc_drafts = [
            dr
            for dr in db.query(DocumentDraft)
            .filter_by(document_id=doc.id)
            .order_by(DocumentDraft.updated_at.desc())
            .all()
            if _can_view_draft(user, doc, dr, db)
        ]
        if status == "draft" and doc.status != "draft":
            if not any(dr.status == "draft" for dr in doc_drafts):
                continue

        latest_draft = doc_drafts[0] if doc_drafts else None
        latest_draft_is_stale = bool(
            latest_draft
            and pub_ver
            and latest_draft.base_version_number is not None
            and latest_draft.base_version_number < pub_ver.version_number
        )

        can_edit = check_document_access(user, doc, "edit", db)
        can_publish = check_document_access(user, doc, "publish", db)
        can_delete = check_document_access(user, doc, "delete", db)

        filtered.append({
            "id": doc.id,
            "title": doc.title,
            "slug": doc.slug,
            "description": doc.description,
            "status": doc.status,
            "department_name": doc.department.name if doc.department else "",
            "department_slug": doc.department.slug if doc.department else "",
            "category_name": doc.category.name if doc.category else "Sem categoria",
            "published_version_number": pub_ver.version_number if pub_ver else None,
            "latest_version_number": latest_ver.version_number if latest_ver else 1,
            "has_draft": len(doc_drafts) > 0 or doc.status == "draft",
            "draft_count": len(doc_drafts),
            "latest_draft_id": latest_draft.id if latest_draft else None,
            "latest_draft_base_version_number": latest_draft.base_version_number if latest_draft else None,
            "latest_draft_is_stale": latest_draft_is_stale,
            "updated_at": doc.updated_at.strftime("%d/%m/%Y %H:%M") if doc.updated_at else "",
            "tags": [t.name for t in doc.tags],
            "can_edit": can_edit,
            "can_publish": can_publish,
            "can_delete": can_delete,
        })

    return filtered

@api_router.get("/documents/lookup/{identifier}")
def lookup_document(
    identifier: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Permite buscar os detalhes de um documento por slug ou UUID diretamente."""
    doc = db.query(Document).filter(
        or_(Document.id == identifier, Document.slug == identifier)
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    return get_document_details(dept_slug=doc.department.slug, doc_slug=doc.slug, user=user, db=db)

@api_router.get("/documents/lookup/{identifier}/export/pdf")
def lookup_export_document_pdf(
    identifier: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Permite exportar o PDF de um documento por slug ou UUID diretamente."""
    doc = db.query(Document).filter(
        or_(Document.id == identifier, Document.slug == identifier)
    ).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    return export_document_pdf(dept_slug=doc.department.slug, doc_slug=doc.slug, user=user, db=db)

@api_router.get("/documents/{dept_slug}/{doc_slug}")
def get_document_details(
    dept_slug: str,
    doc_slug: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    dept = db.query(Department).filter_by(slug=dept_slug).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Departamento não encontrado")

    doc = db.query(Document).filter_by(department_id=dept.id, slug=doc_slug).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")

    if not check_document_access(user, doc, "view", db):
        raise HTTPException(status_code=403, detail="Acesso negado a este documento")

    # Obter versão exibida:
    # Se usuário for Leitor comum, SEMPRE exibe versão publicada. Se for editor/admin, exibe mais recente
    perms = get_user_effective_permissions(user, db)
    can_edit = check_document_access(user, doc, "edit", db)
    can_publish = check_document_access(user, doc, "publish", db)

    latest_ver = db.query(DocumentVersion).filter_by(document_id=doc.id).order_by(DocumentVersion.version_number.desc()).first()
    pub_ver = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first() if doc.published_version_id else None

    # Por padrão, exibe a versão publicada vigente (ou mais recente se ainda não publicado)
    active_ver = pub_ver or latest_ver

    versions_query = db.query(DocumentVersion).filter_by(document_id=doc.id)
    if not can_edit and pub_ver is not None:
        versions_query = versions_query.filter(DocumentVersion.version_number <= pub_ver.version_number)
    versions = versions_query.order_by(DocumentVersion.version_number.desc()).all()
    drafts = [
        dr
        for dr in db.query(DocumentDraft)
        .filter_by(document_id=doc.id)
        .order_by(DocumentDraft.updated_at.desc())
        .all()
        if _can_view_draft(user, doc, dr, db)
    ]
    comments = db.query(Comment).filter_by(document_id=doc.id).order_by(Comment.created_at.desc()).all()

    return {
        "id": doc.id,
        "title": doc.title,
        "slug": doc.slug,
        "description": doc.description,
        "status": doc.status,
        "department": {
            "id": dept.id,
            "name": dept.name,
            "slug": dept.slug
        },
        "category": {
            "id": doc.category.id if doc.category else None,
            "name": doc.category.name if doc.category else "Geral",
            "slug": doc.category.slug if doc.category else "geral"
        },
        "owner": doc.owner.display_name if doc.owner else "Sistema",
        "current_version": {
            "id": active_ver.id if active_ver else None,
            "version_number": active_ver.version_number if active_ver else 1,
            "title_snapshot": active_ver.title_snapshot if active_ver else doc.title,
            "content_markdown": active_ver.content_markdown if active_ver else "",
            "change_summary": active_ver.change_summary if active_ver else "",
            "created_at": active_ver.created_at.strftime("%d/%m/%Y às %H:%M") if active_ver else "",
            "is_published": active_ver.id == doc.published_version_id if active_ver else False
        },
        "versions": [{
            "id": v.id,
            "version_number": v.version_number,
            "change_summary": v.change_summary,
            "created_by": v.creator.display_name if v.creator else "Usuário",
            "created_at": v.created_at.strftime("%d/%m/%Y %H:%M"),
            "is_published": v.id == doc.published_version_id
        } for v in versions],
        "drafts": [{
            "id": dr.id,
            "title": dr.title,
            "status": dr.status,
            "author_user_id": dr.author_user_id,
            "author_name": dr.author.display_name if dr.author else "Usuário",
            "base_version_id": dr.base_version_id,
            "base_version_number": dr.base_version_number,
            "latest_published_version_number": pub_ver.version_number if pub_ver else None,
            "is_stale": bool(
                pub_ver is not None
                and dr.base_version_number is not None
                and dr.base_version_number < pub_ver.version_number
            ),
            "change_summary": dr.change_summary,
            "updated_at": dr.updated_at.strftime("%d/%m/%Y %H:%M") if dr.updated_at else "",
        } for dr in drafts],
        "comments": [{
            "id": c.id,
            "body": c.body,
            "author": c.author.display_name if c.author else "Anônimo",
            "is_resolved": c.is_resolved,
            "version_id": c.version_id,
            "version_number": next((v.version_number for v in versions if v.id == c.version_id), None),
            "anchor_data": c.anchor_data,
            "is_anchor_outdated": c.is_anchor_outdated,
            "created_at": c.created_at.strftime("%d/%m/%Y %H:%M")
        } for c in comments],
        "tags": [t.name for t in doc.tags],
        "can_edit": can_edit,
        "can_publish": can_publish
    }

@api_router.get("/documents/{doc_id}/version/{version_number}")
def get_specific_version(
    doc_id: str,
    version_number: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc or not check_document_access(user, doc, "view", db):
        raise HTTPException(status_code=403, detail="Acesso não autorizado")

    can_edit = check_document_access(user, doc, "edit", db)
    if not can_edit and doc.status != "published":
        raise HTTPException(status_code=403, detail="Acesso não autorizado a versões não publicadas")

    ver = db.query(DocumentVersion).filter_by(document_id=doc_id, version_number=version_number).first()
    if not ver:
        raise HTTPException(status_code=404, detail="Versão não encontrada")

    if not can_edit and doc.published_version_id:
        pub_ver = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
        if pub_ver and ver.version_number > pub_ver.version_number:
            raise HTTPException(status_code=403, detail="Acesso não autorizado a versões não publicadas")

    return {
        "version_number": ver.version_number,
        "content_markdown": ver.content_markdown,
        "title_snapshot": ver.title_snapshot,
        "change_summary": ver.change_summary,
        "created_at": ver.created_at.strftime("%d/%m/%Y %H:%M"),
        "created_by": ver.creator.display_name if ver.creator else "Sistema",
        "is_published": ver.id == doc.published_version_id
    }

@api_router.get("/documents/{dept_slug}/{doc_slug}/export/pdf")
def export_document_pdf(
    dept_slug: str,
    doc_slug: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Exporta o documento oficial para PDF de alta fidelidade institucional
    com marca d'água corporativa, cabeçalho e rodapé em dois passos.
    """
    dept = db.query(Department).filter_by(slug=dept_slug).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Departamento não encontrado")

    doc = db.query(Document).filter_by(department_id=dept.id, slug=doc_slug).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")

    if not check_document_access(user, doc, "view", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para visualizar ou exportar este documento")

    active_ver = None
    if doc.published_version_id:
        active_ver = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
    if not active_ver:
        active_ver = db.query(DocumentVersion).filter_by(document_id=doc.id).order_by(DocumentVersion.version_number.desc()).first()

    if not active_ver:
        raise HTTPException(status_code=404, detail="Nenhuma versão disponível para exportação")

    pdf_bytes = generate_document_pdf(
        doc=doc,
        version=active_ver,
        department=dept,
        category=doc.category,
        db_session=db
    )

    safe_slug = re.sub(r'["\r\n\\;]', "", doc.slug or "documento").strip() or "documento"
    filename = f"{safe_slug}-v{active_ver.version_number}.pdf"
    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"'
    }

    # Auditoria
    audit = AuditLog(
        actor_user_id=user.id,
        action="DOCUMENT_EXPORT_PDF",
        target_type="document",
        target_id=doc.id,
        details={"version": active_ver.version_number, "filename": filename}
    )
    db.add(audit)
    db.commit()

    return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)

def _attach_tags_to_document(db: Session, doc: Document, tags: Optional[List[str]]) -> None:
    if not tags:
        return
    seen_tag_slugs: set[str] = set()
    tag_cache: dict[str, Tag] = {}
    for raw_tag in tags:
        t_name = (raw_tag or "").strip()
        if not t_name:
            continue
        t_slug = slugify(t_name)
        if not t_slug or t_slug in seen_tag_slugs:
            continue
        seen_tag_slugs.add(t_slug)
        tag = tag_cache.get(t_slug)
        if tag is None:
            tag = db.query(Tag).filter(or_(Tag.slug == t_slug, Tag.name == t_name)).first()
            if not tag:
                tag = Tag(name=t_name, slug=t_slug)
                db.add(tag)
                db.flush()
            tag_cache[t_slug] = tag
        if tag not in doc.tags:
            doc.tags.append(tag)


@api_router.post("/documents")
def create_document(
    req: CreateDocumentRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    dept = db.query(Department).filter_by(id=req.department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Departamento não encontrado")
    if not dept.is_active:
        raise HTTPException(status_code=400, detail="Departamento selecionado está inativo.")

    if not can_user_import_documents(user, db, department_id=dept.id):
        raise HTTPException(
            status_code=403,
            detail="Sem permissão para criar procedimentos neste departamento.",
        )

    clean_slug = slugify(req.slug or "")
    if not clean_slug:
        raise HTTPException(status_code=400, detail="Slug do documento inválido.")

    resolved_category_id = req.category_id.strip() if req.category_id and req.category_id.strip() else None
    if resolved_category_id is not None:
        cat = db.query(Category).filter_by(id=resolved_category_id).first()
        if not cat or (cat.department_id is not None and cat.department_id != dept.id):
            raise HTTPException(
                status_code=400,
                detail="Categoria inválida ou não pertence ao departamento selecionado.",
            )

    # Verifica se já existe slug no departamento
    existing = db.query(Document).filter_by(department_id=dept.id, slug=clean_slug).first()
    if existing:
        raise HTTPException(status_code=400, detail="Já existe um documento com este slug neste departamento.")

    new_doc = Document(
        title=req.title,
        slug=clean_slug,
        description=req.description,
        department_id=dept.id,
        category_id=resolved_category_id,
        owner_user_id=user.id,
        status="draft"
    )

    db.add(new_doc)
    _attach_tags_to_document(db, new_doc, req.tags)
    db.flush()

    v1 = DocumentVersion(
        document_id=new_doc.id,
        version_number=1,
        title_snapshot=new_doc.title,
        content_markdown=req.content_markdown,
        change_summary="Criação inicial do rascunho",
        created_by=user.id
    )
    db.add(v1)

    # Auditoria
    audit = AuditLog(
        actor_user_id=user.id,
        action="DOCUMENT_CREATE",
        target_type="document",
        target_id=new_doc.id,
        details={"title": new_doc.title, "slug": new_doc.slug, "dept": dept.slug}
    )
    db.add(audit)
    db.commit()

    return {"message": "Documento criado com sucesso!", "slug": new_doc.slug, "dept_slug": dept.slug}

@api_router.put("/documents/{doc_id}/save-draft")
def save_document_draft(
    doc_id: str,
    req: SaveDraftRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")

    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para editar este documento")

    now = datetime.now(timezone.utc)
    active_lock = _cleanup_expired_lock(db, doc.id, now)
    if active_lock and active_lock.user_id != user.id:
        raise HTTPException(
            status_code=423,
            detail=_build_lock_status_payload(db, doc.id, user, now, lock=active_lock),
        )
    if active_lock and active_lock.user_id == user.id:
        active_lock.expires_at = now + timedelta(seconds=LOCK_TTL_SECONDS)

    latest_ver = db.query(DocumentVersion).filter_by(document_id=doc.id).order_by(DocumentVersion.version_number.desc()).first()

    # Controle de Concorrência Otimista (ADR-001/005)
    if req.expected_version and latest_ver and latest_ver.version_number != req.expected_version:
        raise HTTPException(
            status_code=409,
            detail=f"Conflito de concorrência: o documento foi atualizado para a versão {latest_ver.version_number}. Recarregue antes de salvar."
        )

    next_ver_num = (latest_ver.version_number + 1) if latest_ver else 1

    resolved_title = req.title.strip() if (req.title and req.title.strip()) else doc.title
    if req.title and req.title.strip() and doc.status != "published":
        doc.title = resolved_title

    new_ver = DocumentVersion(
        document_id=doc.id,
        version_number=next_ver_num,
        title_snapshot=resolved_title,
        content_markdown=req.content_markdown,
        change_summary=req.change_summary or f"Nova versão de trabalho (v{next_ver_num})",
        created_by=user.id
    )
    db.add(new_ver)

    # Atualiza âncoras de comentários não resolvidos se o trecho citado não existir mais
    anchored_comments = (
        db.query(Comment)
        .filter(
            Comment.document_id == doc.id,
            Comment.is_resolved == False,  # noqa: E712
            Comment.anchor_data.isnot(None),
        )
        .all()
    )
    for c in anchored_comments:
        quote = c.anchor_data.get("quote") if isinstance(c.anchor_data, dict) else None
        if isinstance(quote, str) and quote.strip():
            c.is_anchor_outdated = quote.strip() not in req.content_markdown

    audit = AuditLog(
        actor_user_id=user.id,
        action="DOCUMENT_EDIT",
        target_type="document",
        target_id=doc.id,
        details={"version_created": next_ver_num, "change_summary": req.change_summary}
    )
    db.add(audit)
    db.commit()

    return {
        "message": f"Versão {next_ver_num} salva com sucesso!",
        "version_number": next_ver_num,
        "status": doc.status
    }

@api_router.post("/documents/{doc_id}/transition")
def transition_document(
    doc_id: str,
    req: TransitionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")

    now = datetime.now(timezone.utc)
    active_lock = _cleanup_expired_lock(db, doc.id, now)
    if active_lock and active_lock.user_id != user.id:
        raise HTTPException(
            status_code=423,
            detail=_build_lock_status_payload(db, doc.id, user, now, lock=active_lock),
        )

    target = req.target_status
    if target == "published":
        if not check_document_access(user, doc, "publish", db):
            raise HTTPException(status_code=403, detail="Você não tem permissão para publicar este documento")
        latest_ver = db.query(DocumentVersion).filter_by(document_id=doc.id).order_by(DocumentVersion.version_number.desc()).first()
        if not latest_ver:
            raise HTTPException(status_code=400, detail="Documento sem versões registradas")
        if latest_ver.title_snapshot:
            doc.title = latest_ver.title_snapshot
        doc.published_version_id = latest_ver.id
        doc.status = "published"
        doc.archived_at = None
        action_name = "DOCUMENT_PUBLISH"
    elif target == "draft":
        if not check_document_access(user, doc, "edit", db):
            raise HTTPException(status_code=403, detail="Sem permissão para reabrir rascunho")
        doc.status = "draft"
        doc.archived_at = None
        action_name = "DOCUMENT_REOPEN_DRAFT"
    elif target == "archived":
        if not check_document_access(user, doc, "archive", db):
            raise HTTPException(status_code=403, detail="Sem permissão para arquivar")
        doc.status = "archived"
        doc.archived_at = now
        action_name = "DOCUMENT_ARCHIVE"
    else:
        raise HTTPException(status_code=400, detail="Status inválido")

    audit = AuditLog(
        actor_user_id=user.id,
        action=action_name,
        target_type="document",
        target_id=doc.id,
        details={"new_status": doc.status, "published_version_id": doc.published_version_id}
    )
    db.add(audit)
    if target in ("published", "archived"):
        db.query(DocumentLock).filter_by(document_id=doc.id, user_id=user.id).delete()
    db.commit()

    return {"message": f"Documento alterado para status '{doc.status}'", "status": doc.status}


@api_router.patch("/documents/{doc_id}/classification")
def update_document_classification(
    doc_id: str,
    req: UpdateDocumentClassificationRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Altera o departamento e/ou categoria (setor) de um procedimento existente."""
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")

    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(
            status_code=403,
            detail="Você não tem permissão para alterar o departamento ou categoria deste documento",
        )

    now = datetime.now(timezone.utc)
    active_lock = _cleanup_expired_lock(db, doc.id, now)
    if active_lock and active_lock.user_id != user.id:
        raise HTTPException(
            status_code=423,
            detail=_build_lock_status_payload(db, doc.id, user, now, lock=active_lock),
        )

    target_dept = db.query(Department).filter_by(id=req.department_id).first()
    if not target_dept:
        raise HTTPException(status_code=404, detail="Departamento de destino não encontrado")
    if not target_dept.is_active:
        raise HTTPException(status_code=400, detail="Departamento de destino está inativo")

    if target_dept.id != doc.department_id:
        if not can_user_import_documents(user, db, department_id=target_dept.id):
            raise HTTPException(
                status_code=403,
                detail="Você não possui vínculo ou permissão no departamento de destino selecionado",
            )
        collision = (
            db.query(Document)
            .filter(
                Document.department_id == target_dept.id,
                Document.slug == doc.slug,
                Document.id != doc.id,
            )
            .first()
        )
        if collision:
            raise HTTPException(
                status_code=409,
                detail=f"Já existe um procedimento com o código '{doc.slug}' no departamento '{target_dept.name}'.",
            )

    target_category = None
    if req.category_id:
        target_category = db.query(Category).filter_by(id=req.category_id).first()
        if not target_category:
            raise HTTPException(status_code=404, detail="Categoria selecionada não encontrada")
        if target_category.department_id is not None and target_category.department_id != target_dept.id:
            raise HTTPException(
                status_code=400,
                detail="A categoria selecionada pertence a outro departamento",
            )

    old_dept_id = doc.department_id
    old_cat_id = doc.category_id

    doc.department_id = target_dept.id
    doc.category_id = target_category.id if target_category else None
    doc.updated_at = now

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="DOCUMENT_CLASSIFICATION_UPDATE",
            target_type="document",
            target_id=doc.id,
            details={
                "old_department_id": old_dept_id,
                "new_department_id": doc.department_id,
                "old_category_id": old_cat_id,
                "new_category_id": doc.category_id,
            },
        )
    )
    db.commit()

    return {
        "message": "Departamento e categoria atualizados com sucesso.",
        "slug": doc.slug,
        "department": {
            "id": target_dept.id,
            "name": target_dept.name,
            "slug": target_dept.slug,
        },
        "category": {
            "id": target_category.id if target_category else None,
            "name": target_category.name if target_category else "Geral",
            "slug": target_category.slug if target_category else "geral",
        },
    }


def _can_view_draft(user: User, doc: Document, draft: DocumentDraft, db: Session) -> bool:
    """
    Visibilidade estrita de rascunho:
    - Somente o autor do rascunho pode vê-lo enquanto não for publicado.
    - Leitores comuns nunca veem rascunhos.
    """
    if not check_document_access(user, doc, "view", db):
        return False
    return draft.author_user_id == user.id


def _serialize_draft(db: Session, doc: Document, draft: DocumentDraft) -> dict:
    pub_ver = (
        db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
        if doc.published_version_id
        else None
    )
    is_stale = bool(
        pub_ver is not None
        and draft.base_version_number is not None
        and draft.base_version_number < pub_ver.version_number
    )
    return {
        "id": draft.id,
        "document_id": draft.document_id,
        "title": draft.title,
        "content_markdown": draft.content_markdown,
        "change_summary": draft.change_summary,
        "status": draft.status,
        "author_user_id": draft.author_user_id,
        "author_name": draft.author.display_name if draft.author else "Usuário",
        "base_version_id": draft.base_version_id,
        "base_version_number": draft.base_version_number,
        "latest_published_version_number": pub_ver.version_number if pub_ver else None,
        "is_stale": is_stale,
        "created_at": draft.created_at.strftime("%d/%m/%Y %H:%M") if draft.created_at else "",
        "updated_at": draft.updated_at.strftime("%d/%m/%Y %H:%M") if draft.updated_at else "",
    }


@api_router.get("/documents/{doc_id}/drafts/{draft_id}")
def get_document_draft(
    doc_id: str,
    draft_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc or not check_document_access(user, doc, "view", db):
        raise HTTPException(status_code=403, detail="Acesso não autorizado")
    draft = db.query(DocumentDraft).filter_by(id=draft_id, document_id=doc.id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Rascunho não encontrado")
    if not _can_view_draft(user, doc, draft, db):
        raise HTTPException(status_code=403, detail="Este rascunho é privado e pertence a outro autor")
    return _serialize_draft(db, doc, draft)


@api_router.post("/documents/{doc_id}/drafts")
def create_document_draft(
    doc_id: str,
    req: CreateOrUpdateDraftRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Sem permissão para criar rascunho")

    base_ver = None
    if req.base_version_number is not None:
        base_ver = (
            db.query(DocumentVersion)
            .filter_by(document_id=doc.id, version_number=req.base_version_number)
            .first()
        )
        if not base_ver:
            raise HTTPException(status_code=404, detail="Versão base não encontrada.")
    elif doc.published_version_id:
        base_ver = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
    else:
        base_ver = (
            db.query(DocumentVersion)
            .filter_by(document_id=doc.id)
            .order_by(DocumentVersion.version_number.desc())
            .first()
        )

    draft_status = "draft"
    draft = DocumentDraft(
        document_id=doc.id,
        author_user_id=user.id,
        base_version_id=base_ver.id if base_ver else None,
        base_version_number=base_ver.version_number if base_ver else None,
        title=req.title or (base_ver.title_snapshot if base_ver else doc.title),
        content_markdown=req.content_markdown,
        change_summary=req.change_summary or "Rascunho de trabalho",
        status=draft_status,
    )
    db.add(draft)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="DRAFT_CREATE",
            target_type="document",
            target_id=doc.id,
            details={"draft_id": draft.id, "base_version_number": draft.base_version_number},
        )
    )
    db.commit()
    db.refresh(draft)
    return _serialize_draft(db, doc, draft)


@api_router.put("/documents/{doc_id}/drafts/{draft_id}")
def update_document_draft(
    doc_id: str,
    draft_id: str,
    req: CreateOrUpdateDraftRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Sem permissão para editar este rascunho")

    draft = db.query(DocumentDraft).filter_by(id=draft_id, document_id=doc.id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Rascunho não encontrado")
    if draft.status == "draft" and draft.author_user_id != user.id:
        raise HTTPException(status_code=403, detail="Somente o autor pode editar este rascunho privado")

    if req.title:
        draft.title = req.title
    draft.content_markdown = req.content_markdown
    if req.change_summary is not None:
        draft.change_summary = req.change_summary
    draft.status = "draft"
    draft.updated_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="DRAFT_SAVE",
            target_type="document",
            target_id=doc.id,
            details={"draft_id": draft.id, "status": draft.status},
        )
    )
    db.commit()
    db.refresh(draft)
    return _serialize_draft(db, doc, draft)


@api_router.post("/documents/{doc_id}/drafts/{draft_id}/rebase")
def rebase_document_draft(
    doc_id: str,
    draft_id: str,
    req: RebaseDraftRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Sem permissão para atualizar este rascunho")

    draft = db.query(DocumentDraft).filter_by(id=draft_id, document_id=doc.id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Rascunho não encontrado")
    if draft.status == "draft" and draft.author_user_id != user.id:
        raise HTTPException(status_code=403, detail="Somente o autor pode atualizar este rascunho privado")

    pub_ver = (
        db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
        if doc.published_version_id
        else db.query(DocumentVersion).filter_by(document_id=doc.id).order_by(DocumentVersion.version_number.desc()).first()
    )
    if not pub_ver:
        raise HTTPException(status_code=400, detail="Documento sem versão publicada para atualizar")

    draft.base_version_id = pub_ver.id
    draft.base_version_number = pub_ver.version_number
    if req.use_latest_content:
        draft.content_markdown = pub_ver.content_markdown
        draft.title = pub_ver.title_snapshot
    else:
        if req.content_markdown is not None:
            draft.content_markdown = req.content_markdown
        if req.title:
            draft.title = req.title
    draft.updated_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="DRAFT_REBASE",
            target_type="document",
            target_id=doc.id,
            details={"draft_id": draft.id, "new_base_version": pub_ver.version_number},
        )
    )
    db.commit()
    db.refresh(draft)
    return _serialize_draft(db, doc, draft)


@api_router.post("/documents/{doc_id}/drafts/{draft_id}/publish")
def publish_document_draft(
    doc_id: str,
    draft_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "publish", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para publicar este documento")

    draft = db.query(DocumentDraft).filter_by(id=draft_id, document_id=doc.id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Rascunho não encontrado")
    if draft.status == "draft" and draft.author_user_id != user.id:
        raise HTTPException(status_code=403, detail="Este rascunho privado ainda não foi submetido para revisão")

    now = datetime.now(timezone.utc)
    active_lock = _cleanup_expired_lock(db, doc.id, now)
    if active_lock and active_lock.user_id != user.id:
        raise HTTPException(
            status_code=423,
            detail=_build_lock_status_payload(db, doc.id, user, now, lock=active_lock),
        )

    pub_ver = (
        db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
        if doc.published_version_id
        else None
    )
    if (
        pub_ver is not None
        and draft.base_version_number is not None
        and draft.base_version_number < pub_ver.version_number
    ):
        raise HTTPException(
            status_code=409,
            detail={
                "code": "STALE_DRAFT",
                "message": (
                    f"Este rascunho foi criado a partir da versão v{draft.base_version_number}, "
                    f"mas já existe uma versão publicada mais recente (v{pub_ver.version_number})."
                ),
                "base_version_number": draft.base_version_number,
                "latest_published_version_number": pub_ver.version_number,
                "draft_id": draft.id,
            },
        )

    latest_ver = (
        db.query(DocumentVersion)
        .filter_by(document_id=doc.id)
        .order_by(DocumentVersion.version_number.desc())
        .first()
    )
    next_ver_num = (latest_ver.version_number + 1) if latest_ver else 1

    doc.title = draft.title
    new_ver = DocumentVersion(
        document_id=doc.id,
        version_number=next_ver_num,
        title_snapshot=draft.title,
        content_markdown=draft.content_markdown,
        change_summary=draft.change_summary or f"Publicação do rascunho (v{next_ver_num})",
        created_by=user.id,
    )
    db.add(new_ver)
    db.flush()

    doc.published_version_id = new_ver.id
    doc.status = "published"
    doc.updated_at = now

    # Atualiza âncoras de comentários não resolvidos
    anchored_comments = (
        db.query(Comment)
        .filter(
            Comment.document_id == doc.id,
            Comment.is_resolved == False,  # noqa: E712
            Comment.anchor_data.isnot(None),
        )
        .all()
    )
    for c in anchored_comments:
        quote = c.anchor_data.get("quote") if isinstance(c.anchor_data, dict) else None
        if isinstance(quote, str) and quote.strip():
            c.is_anchor_outdated = quote.strip() not in draft.content_markdown

    db.delete(draft)
    db.query(DocumentLock).filter_by(document_id=doc.id, user_id=user.id).delete()
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="DOCUMENT_PUBLISH",
            target_type="document",
            target_id=doc.id,
            details={"version_published": next_ver_num, "from_draft_id": draft_id},
        )
    )
    db.commit()

    return {
        "message": f"Versão v{next_ver_num} publicada com sucesso!",
        "version_number": next_ver_num,
        "status": doc.status,
    }


@api_router.delete("/documents/{doc_id}/drafts/{draft_id}")
def delete_document_draft(
    doc_id: str,
    draft_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Sem permissão para excluir rascunho")

    draft = db.query(DocumentDraft).filter_by(id=draft_id, document_id=doc.id).first()
    if not draft:
        raise HTTPException(status_code=404, detail="Rascunho não encontrado")
    if draft.status == "draft" and draft.author_user_id != user.id:
        raise HTTPException(status_code=403, detail="Somente o autor pode excluir este rascunho privado")

    draft_title = draft.title
    db.delete(draft)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="DRAFT_DISCARD",
            target_type="document",
            target_id=doc.id,
            details={"draft_id": draft_id, "title": draft_title},
        )
    )
    db.commit()
    return {"message": "Rascunho excluído com sucesso.", "draft_id": draft_id}


LOCK_TTL_SECONDS = 300


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _cleanup_expired_lock(db: Session, doc_id: str, now: datetime) -> Optional[DocumentLock]:
    lock = db.query(DocumentLock).filter_by(document_id=doc_id).first()
    if lock and _ensure_utc(lock.expires_at) <= now:
        db.delete(lock)
        db.flush()
        return None
    return lock


def _build_lock_status_payload(
    db: Session,
    doc_id: str,
    user: User,
    now: datetime,
    lock: Optional[DocumentLock] = None,
) -> dict:
    if lock is None:
        lock = _cleanup_expired_lock(db, doc_id, now)

    queue_entries = (
        db.query(DocumentEditQueue)
        .filter_by(document_id=doc_id)
        .order_by(DocumentEditQueue.requested_at.asc(), DocumentEditQueue.id.asc())
        .all()
    )
    in_queue = any(entry.user_id == user.id for entry in queue_entries)
    queue_position = next((idx + 1 for idx, entry in enumerate(queue_entries) if entry.user_id == user.id), None)
    is_first_in_queue = bool(queue_entries and queue_entries[0].user_id == user.id)

    locked_by = None
    holder_name = "outro usuário"
    if lock:
        holder = db.query(User).filter_by(id=lock.user_id).first()
        holder_name = holder.display_name if holder else "Usuário"
        locked_by = {
            "user_id": lock.user_id,
            "display_name": holder_name,
            "email": holder.email if holder else "",
        }

    held_by_me = bool(lock and lock.user_id == user.id)
    can_acquire = (lock is None and (not queue_entries or is_first_in_queue)) or held_by_me

    return {
        "document_id": doc_id,
        "locked": lock is not None,
        "held_by_me": held_by_me,
        "locked_by": locked_by,
        "locked_at": _ensure_utc(lock.locked_at).isoformat() if lock else None,
        "expires_at": _ensure_utc(lock.expires_at).isoformat() if lock else None,
        "queue_count": len(queue_entries),
        "in_queue": in_queue,
        "queue_position": queue_position,
        "can_acquire": can_acquire,
        "message": (
            f"Este documento está sendo editado no momento por {holder_name}."
            if lock and not held_by_me
            else "Documento disponível para edição."
        ),
    }


@api_router.post("/documents/{doc_id}/lock")
def acquire_document_lock(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para editar este documento")

    now = datetime.now(timezone.utc)
    lock = _cleanup_expired_lock(db, doc.id, now)
    if lock and lock.user_id != user.id:
        db.commit()
        raise HTTPException(
            status_code=423,
            detail=_build_lock_status_payload(db, doc.id, user, now, lock=lock),
        )

    if not lock:
        queue_entries = (
            db.query(DocumentEditQueue)
            .filter_by(document_id=doc.id)
            .order_by(DocumentEditQueue.requested_at.asc(), DocumentEditQueue.id.asc())
            .all()
        )
        if queue_entries and queue_entries[0].user_id != user.id:
            db.commit()
            raise HTTPException(
                status_code=423,
                detail=_build_lock_status_payload(db, doc.id, user, now, lock=None),
            )

    if lock and lock.user_id == user.id:
        lock.expires_at = now + timedelta(seconds=LOCK_TTL_SECONDS)
    else:
        lock = DocumentLock(
            document_id=doc.id,
            user_id=user.id,
            locked_at=now,
            expires_at=now + timedelta(seconds=LOCK_TTL_SECONDS),
        )
        db.add(lock)

    db.query(DocumentEditQueue).filter_by(document_id=doc.id, user_id=user.id).delete()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        current_lock = _cleanup_expired_lock(db, doc.id, now)
        raise HTTPException(
            status_code=423,
            detail=_build_lock_status_payload(db, doc.id, user, now, lock=current_lock),
        )
    return _build_lock_status_payload(db, doc.id, user, now, lock=lock)


@api_router.post("/documents/{doc_id}/lock/heartbeat")
def heartbeat_document_lock(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para editar este documento")

    now = datetime.now(timezone.utc)
    lock = _cleanup_expired_lock(db, doc.id, now)
    if not lock or lock.user_id != user.id:
        db.commit()
        raise HTTPException(status_code=409, detail="Você não possui o lock ativo de edição deste documento.")

    lock.expires_at = now + timedelta(seconds=LOCK_TTL_SECONDS)
    db.commit()
    return _build_lock_status_payload(db, doc.id, user, now, lock=lock)


@api_router.delete("/documents/{doc_id}/lock")
def release_document_lock(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para editar este documento")

    deleted = db.query(DocumentLock).filter_by(document_id=doc.id, user_id=user.id).delete()
    db.commit()
    return {"released": bool(deleted), "document_id": doc.id}


@api_router.post("/documents/{doc_id}/lock/queue")
def join_document_edit_queue(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para editar este documento")

    now = datetime.now(timezone.utc)
    existing = db.query(DocumentEditQueue).filter_by(document_id=doc.id, user_id=user.id).first()
    if not existing:
        db.add(DocumentEditQueue(document_id=doc.id, user_id=user.id, requested_at=now))
    db.commit()
    return _build_lock_status_payload(db, doc.id, user, now)


@api_router.delete("/documents/{doc_id}/lock/queue")
def leave_document_edit_queue(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para editar este documento")

    db.query(DocumentEditQueue).filter_by(document_id=doc.id, user_id=user.id).delete()
    db.commit()
    return _build_lock_status_payload(db, doc.id, user, datetime.now(timezone.utc))


@api_router.get("/documents/{doc_id}/lock/status")
def get_document_lock_status(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "view", db):
        raise HTTPException(status_code=403, detail="Acesso não autorizado")

    now = datetime.now(timezone.utc)
    lock = _cleanup_expired_lock(db, doc.id, now)
    db.commit()
    return _build_lock_status_payload(db, doc.id, user, now, lock=lock)


VIEWER_TTL_SECONDS = 60


class BatchDeleteDocumentsRequest(BaseModel):
    document_ids: List[str]


def _cleanup_expired_viewers(db: Session, doc_id: str, now: datetime) -> List[DocumentViewer]:
    viewers = db.query(DocumentViewer).filter_by(document_id=doc_id).all()
    active: List[DocumentViewer] = []
    for v in viewers:
        if _ensure_utc(v.expires_at) <= now:
            db.delete(v)
        else:
            active.append(v)
    db.flush()
    return active


@api_router.post("/documents/{doc_id}/presence")
def register_document_presence(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "view", db):
        raise HTTPException(status_code=403, detail="Acesso não autorizado")

    now = datetime.now(timezone.utc)
    _cleanup_expired_viewers(db, doc.id, now)
    viewer = db.query(DocumentViewer).filter_by(document_id=doc.id, user_id=user.id).first()
    expires = now + timedelta(seconds=VIEWER_TTL_SECONDS)
    if viewer:
        viewer.expires_at = expires
    else:
        db.add(DocumentViewer(document_id=doc.id, user_id=user.id, expires_at=expires))
    db.commit()
    return {"active": True, "document_id": doc.id, "expires_at": expires.isoformat()}


@api_router.delete("/documents/{doc_id}/presence")
def remove_document_presence(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(DocumentViewer).filter_by(document_id=doc_id, user_id=user.id).delete()
    db.commit()
    return {"active": False, "document_id": doc_id}


def _collect_and_delete_document(doc: Document, user: User, db: Session, now: datetime) -> List[Path]:
    if not check_document_access(user, doc, "delete", db):
        raise HTTPException(
            status_code=403,
            detail=f"Você não tem permissão para excluir o manual '{doc.title}'.",
        )

    active_lock = _cleanup_expired_lock(db, doc.id, now)
    if active_lock:
        holder = db.query(User).filter_by(id=active_lock.user_id).first()
        holder_name = holder.display_name if holder else "outro usuário"
        raise HTTPException(
            status_code=423,
            detail=f"O manual '{doc.title}' está sendo editado por {holder_name} e não pode ser excluído.",
        )

    active_viewers = _cleanup_expired_viewers(db, doc.id, now)
    other_viewers = [v for v in active_viewers if v.user_id != user.id]
    if other_viewers:
        viewer_user = db.query(User).filter_by(id=other_viewers[0].user_id).first()
        viewer_name = viewer_user.display_name if viewer_user else "outro usuário"
        raise HTTPException(
            status_code=423,
            detail=f"O manual '{doc.title}' está aberto em leitura por {viewer_name} e não pode ser excluído.",
        )

    files_to_unlink: List[Path] = []
    media_rows = db.query(Media).filter_by(document_id=doc.id).all()
    for m in media_rows:
        if m.storage_key:
            files_to_unlink.append(STORAGE_MEDIA_DIR / m.storage_key)
            files_to_unlink.append(STORAGE_ORIGINALS_DIR / m.storage_key)

    doc_title = doc.title
    doc_slug = doc.slug
    doc_id = doc.id

    doc.published_version_id = None
    db.flush()
    db.query(DocumentViewer).filter_by(document_id=doc_id).delete()
    db.query(DocumentEditQueue).filter_by(document_id=doc_id).delete()
    db.query(DocumentLock).filter_by(document_id=doc_id).delete()
    db.query(DocumentDraft).filter_by(document_id=doc_id).delete()
    db.query(Comment).filter_by(document_id=doc_id).delete()
    db.query(Media).filter_by(document_id=doc_id).delete()
    db.query(DocumentPermission).filter_by(document_id=doc_id).delete()
    db.execute(document_tags.delete().where(document_tags.c.document_id == doc_id))
    db.query(DocumentVersion).filter_by(document_id=doc_id).delete()
    db.delete(doc)

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="DOCUMENT_DELETE",
            target_type="document",
            target_id=doc_id,
            details={"title": doc_title, "slug": doc_slug},
        )
    )
    return files_to_unlink


@api_router.post("/documents/batch-delete")
def batch_delete_documents(
    req: BatchDeleteDocumentsRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    unique_ids = list(dict.fromkeys([d.strip() for d in req.document_ids if d and d.strip()]))
    if not unique_ids:
        raise HTTPException(status_code=400, detail="Selecione ao menos um manual para exclusão.")

    now = datetime.now(timezone.utc)
    files_to_unlink: List[Path] = []
    deleted_titles: List[str] = []

    for doc_id in unique_ids:
        doc = db.query(Document).filter_by(id=doc_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail=f"Documento '{doc_id}' não encontrado.")
        deleted_titles.append(doc.title)
        files_to_unlink.extend(_collect_and_delete_document(doc, user, db, now))

    db.commit()
    for p in files_to_unlink:
        if p.exists():
            p.unlink(missing_ok=True)

    return {
        "deleted_count": len(unique_ids),
        "deleted_ids": unique_ids,
        "message": f"{len(unique_ids)} manual(is) excluído(s) com sucesso.",
    }


@api_router.delete("/documents/{doc_id}")
def delete_single_document(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")

    now = datetime.now(timezone.utc)
    files_to_unlink = _collect_and_delete_document(doc, user, db, now)
    db.commit()
    for p in files_to_unlink:
        if p.exists():
            p.unlink(missing_ok=True)

    return {"deleted": True, "document_id": doc_id, "message": "Manual excluído com sucesso."}

@api_router.post("/documents/{doc_id}/comments")
def add_comment(
    doc_id: str,
    req: AddCommentRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc or not check_document_access(user, doc, "comment", db):
        raise HTTPException(status_code=403, detail="Acesso não autorizado")

    body_clean = (req.body or "").strip()
    if not body_clean:
        raise HTTPException(status_code=400, detail="O conteúdo do comentário não pode estar vazio.")

    resolved_version_id = req.version_id
    version_number = None
    if resolved_version_id:
        ver = db.query(DocumentVersion).filter_by(id=resolved_version_id, document_id=doc.id).first()
        if not ver:
            raise HTTPException(status_code=404, detail="Versão informada não encontrada para este documento.")
        version_number = ver.version_number
    else:
        target_ver = None
        if doc.published_version_id:
            target_ver = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
        if not target_ver:
            target_ver = (
                db.query(DocumentVersion)
                .filter_by(document_id=doc.id)
                .order_by(DocumentVersion.version_number.desc())
                .first()
            )
        if target_ver:
            resolved_version_id = target_ver.id
            version_number = target_ver.version_number

    new_comment = Comment(
        document_id=doc.id,
        version_id=resolved_version_id,
        author_id=user.id,
        body=body_clean,
        anchor_data=req.anchor_data
    )
    db.add(new_comment)
    db.commit()
    db.refresh(new_comment)

    return {
        "message": "Comentário adicionado com sucesso!",
        "id": new_comment.id,
        "comment_id": new_comment.id,
        "author": user.display_name,
        "body": new_comment.body,
        "is_resolved": new_comment.is_resolved,
        "version_id": new_comment.version_id,
        "version_number": version_number,
        "anchor_data": new_comment.anchor_data,
        "is_anchor_outdated": new_comment.is_anchor_outdated,
        "created_at": new_comment.created_at.strftime("%d/%m/%Y %H:%M") if new_comment.created_at else "",
    }

@api_router.post("/comments/{comment_id}/resolve")
def resolve_comment(
    comment_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    comment = db.query(Comment).filter_by(id=comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")

    doc = db.query(Document).filter_by(id=comment.document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")

    if comment.author_id != user.id and not check_document_access(user, doc, "edit", db):
        raise HTTPException(
            status_code=403,
            detail="Sem permissão para resolver ou reabrir este comentário.",
        )

    comment.is_resolved = not comment.is_resolved
    if comment.is_resolved:
        comment.resolved_by = user.id
        comment.resolved_at = datetime.now(timezone.utc)
    else:
        comment.resolved_by = None
        comment.resolved_at = None

    db.commit()
    return {"message": "Status do comentário atualizado", "is_resolved": comment.is_resolved}

# 4. Pipeline Real de Importação de DOCX (Preservação do Original + Conversão para Markdown)
MAX_BATCH_DOCX_FILES = 50
MAX_BATCH_TOTAL_BYTES = 150 * 1024 * 1024  # 150 MB por lote

ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
ALLOWED_ATTACHMENT_EXTENSIONS = {".pdf", ".docx", ".xlsx", ".csv", ".txt"}
EXTENSION_MIME_MAP = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv",
    ".txt": "text/plain",
}


def _validate_docx_bytes(contents: bytes) -> None:
    """Valida tamanho máximo e integridade estrutural OpenXML (.docx)."""
    if not contents or len(contents) == 0:
        raise HTTPException(
            status_code=400,
            detail="O arquivo DOCX enviado está vazio.",
        )

    max_bytes = settings.MAX_DOC_SIZE_MB * 1024 * 1024  # 50MB conforme ADR-005
    if len(contents) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"O arquivo excede o limite máximo permitido de {settings.MAX_DOC_SIZE_MB}MB.",
        )

    if not zipfile.is_zipfile(io.BytesIO(contents)):
        raise HTTPException(
            status_code=400,
            detail="Arquivo DOCX inválido ou corrompido (estrutura OpenXML ausente).",
        )

    with zipfile.ZipFile(io.BytesIO(contents)) as zf:
        if "word/document.xml" not in zf.namelist():
            raise HTTPException(
                status_code=400,
                detail="Arquivo DOCX inválido: documento principal (word/document.xml) não encontrado.",
            )


def _resolve_unique_slug(db: Session, department_id: str, base_slug: str) -> str:
    """Garante slug único no departamento acrescentando sufixo incremental se necessário."""
    clean_base = (base_slug or "procedimento-importado").strip("-")[:80] or "procedimento-importado"
    candidate = clean_base
    suffix = 2
    while db.query(Document).filter_by(department_id=department_id, slug=candidate).first():
        tail = f"-{suffix}"
        candidate = f"{clean_base[: 80 - len(tail)]}{tail}"
        suffix += 1
    return candidate


def _persist_imported_docx(
    db: Session,
    user: User,
    dept: Department,
    category_id: Optional[str],
    file_token: str,
    title: str,
    slug: str,
    content_markdown: str,
    change_summary: Optional[str],
    original_filename: Optional[str] = None,
    action_name: str = "DOCUMENT_IMPORT_DOCX",
    tags: Optional[List[str]] = None,
) -> Document:
    """Persiste documento em rascunho, v1, arquivo original, Media e trilha de auditoria."""
    try:
        uuid.UUID(str(file_token))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=400, detail="Token de arquivo inválido.")

    temp_root = STORAGE_TEMP_DIR.resolve()
    temp_file = (STORAGE_TEMP_DIR / f"{file_token}.docx").resolve()
    if not temp_file.is_relative_to(temp_root):
        raise HTTPException(status_code=400, detail="Token de arquivo inválido.")
    if not temp_file.exists():
        raise HTTPException(status_code=404, detail="Arquivo original temporário expirou ou não foi encontrado")

    with open(temp_file, "rb") as f:
        file_bytes = f.read()

    sha256 = calculate_sha256(file_bytes)
    size_bytes = len(file_bytes)

    doc = Document(
        title=title,
        slug=slug,
        department_id=dept.id,
        category_id=category_id if category_id else None,
        owner_user_id=user.id,
        status="draft",
    )
    _attach_tags_to_document(db, doc, tags)
    db.add(doc)
    db.flush()

    originals_root = STORAGE_ORIGINALS_DIR.resolve()
    final_filename = f"{doc.id}_{file_token}.docx"
    final_path = (STORAGE_ORIGINALS_DIR / final_filename).resolve()
    if not final_path.is_relative_to(originals_root):
        raise HTTPException(status_code=400, detail="Caminho de destino inválido.")
    shutil.move(str(temp_file), str(final_path))

    v1 = DocumentVersion(
        document_id=doc.id,
        version_number=1,
        title_snapshot=doc.title,
        content_markdown=content_markdown,
        change_summary=change_summary or "Importação do acervo original em DOCX",
        created_by=user.id,
    )
    db.add(v1)
    db.flush()

    stored_original_name = original_filename or f"{slug}.docx"
    media_entry = Media(
        document_id=doc.id,
        created_in_version_id=v1.id,
        uploaded_by=user.id,
        original_filename=stored_original_name,
        storage_key=str(final_filename),
        mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size_bytes=size_bytes,
        sha256=sha256,
    )
    db.add(media_entry)

    # Registra imagens embutidas extraídas do DOCX na tabela Media para rastreabilidade e limpeza
    seen_img_ids: set[str] = set()
    for img_id in re.findall(r"/api/media/([A-Za-z0-9_-]+)", content_markdown or ""):
        if img_id in seen_img_ids:
            continue
        seen_img_ids.add(img_id)
        for img_file in STORAGE_MEDIA_DIR.glob(f"{img_id}.*"):
            if not img_file.is_file():
                continue
            existing_media = db.query(Media).filter(
                or_(Media.id == img_id, Media.storage_key == img_file.name)
            ).first()
            if existing_media:
                break
            img_bytes = img_file.read_bytes()
            img_ext = img_file.suffix.lower()
            img_mime = EXTENSION_MIME_MAP.get(img_ext) or mimetypes.guess_type(img_file.name)[0] or "image/png"
            db.add(
                Media(
                    id=img_id,
                    document_id=doc.id,
                    created_in_version_id=v1.id,
                    uploaded_by=user.id,
                    original_filename=img_file.name,
                    storage_key=img_file.name,
                    mime_type=img_mime,
                    size_bytes=len(img_bytes),
                    sha256=calculate_sha256(img_bytes),
                )
            )
            break

    audit = AuditLog(
        actor_user_id=user.id,
        action=action_name,
        target_type="document",
        target_id=doc.id,
        details={
            "original_filename": stored_original_name,
            "sha256": sha256,
            "size_bytes": size_bytes,
            "department": dept.name,
        },
    )
    db.add(audit)
    db.commit()
    return doc


@api_router.post("/imports/docx-upload")
def docx_upload(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    SEC-02: Recebe o arquivo DOCX original mediante autenticação (`get_current_user`)
    e verificação de permissão de autoria/importação documental.
    Calcula SHA-256, extrai imagens embutidas para o storage e converte títulos,
    parágrafos, listas e tabelas em Markdown canônico.
    """
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Sessão não autenticada. Faça login para continuar.",
        )

    if isinstance(user, User):
        if not can_user_import_documents(user, db):
            raise HTTPException(
                status_code=403,
                detail="Você não possui permissão para importar documentos no acervo.",
            )

    if not file or not file.filename or not file.filename.lower().endswith(".docx"):
        raise HTTPException(
            status_code=400,
            detail="Formato inválido. Apenas arquivos Word (.docx) são aceitos.",
        )

    if hasattr(file, "file"):
        contents = file.file.read()
    else:
        contents = file.read()

    try:
        _validate_docx_bytes(contents)
        extracted = extract_docx_content(contents, file.filename)
        return extracted
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Falha ao processar o arquivo DOCX. Verifique se o documento não está corrompido.",
        )


@api_router.post("/imports/docx-confirm")
def docx_confirm(
    req: DocxConfirmRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Consolida o rascunho importado, armazena o DOCX original em definitivo e vincula metadados.
    """
    dept = db.query(Department).filter_by(id=req.department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Departamento de destino não encontrado")
    if not dept.is_active:
        raise HTTPException(status_code=400, detail="Departamento de destino está inativo.")

    if not can_user_import_documents(user, db, department_id=dept.id):
        raise HTTPException(
            status_code=403,
            detail="Você não possui permissão para importar documentos neste departamento.",
        )

    clean_slug = slugify(req.slug or "")
    if not clean_slug:
        raise HTTPException(status_code=400, detail="Slug do documento inválido.")

    resolved_category_id = req.category_id.strip() if req.category_id and req.category_id.strip() else None
    if resolved_category_id is not None:
        cat = db.query(Category).filter_by(id=resolved_category_id).first()
        if not cat or (cat.department_id is not None and cat.department_id != dept.id):
            raise HTTPException(
                status_code=400,
                detail="Categoria inválida ou não pertence ao departamento selecionado.",
            )

    existing = db.query(Document).filter_by(department_id=dept.id, slug=clean_slug).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Já existe um documento com o slug '{clean_slug}' no departamento {dept.name}")

    doc = _persist_imported_docx(
        db=db,
        user=user,
        dept=dept,
        category_id=resolved_category_id,
        file_token=req.file_token,
        title=req.title,
        slug=clean_slug,
        content_markdown=req.content_markdown,
        change_summary=req.change_summary,
        original_filename=f"{clean_slug}.docx",
        action_name="DOCUMENT_IMPORT_DOCX",
        tags=req.tags,
    )

    return {
        "message": "Manual importado com sucesso como rascunho!",
        "document_id": doc.id,
        "title": doc.title,
        "slug": doc.slug,
        "department_slug": dept.slug
    }


@api_router.post("/imports/docx-batch")
def docx_batch_upload(
    department_id: str = Form(...),
    category_id: Optional[str] = Form(None),
    files: List[UploadFile] = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Importação em lote de múltiplos `.docx` ou pacotes `.zip` (ex.: exportados de pastas do Dropbox)
    para um departamento/categoria de destino, criando cada procedimento como rascunho (`draft`).
    """
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Sessão não autenticada. Faça login para continuar.",
        )

    dept = db.query(Department).filter_by(id=department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Departamento de destino não encontrado")
    if not dept.is_active:
        raise HTTPException(status_code=400, detail="Departamento de destino está inativo.")

    if not can_user_import_documents(user, db, department_id=dept.id):
        raise HTTPException(
            status_code=403,
            detail="Você não possui permissão para importar documentos neste departamento.",
        )

    resolved_category_id = category_id.strip() if category_id and category_id.strip() else None
    if resolved_category_id:
        cat = db.query(Category).filter_by(id=resolved_category_id).first()
        if not cat or (cat.department_id is not None and cat.department_id != dept.id):
            raise HTTPException(
                status_code=404,
                detail="Categoria de destino não encontrada para este departamento",
            )

    max_doc_bytes = settings.MAX_DOC_SIZE_MB * 1024 * 1024
    entries: List[tuple[str, bytes]] = []
    results = []
    imported_count = 0
    failed_count = 0
    total_extracted_bytes = 0
    total_candidate_count = 0

    for upload in files:
        if not upload or not upload.filename:
            continue
        raw_name = Path(upload.filename).name
        lower_name = raw_name.lower()
        raw_bytes = upload.file.read() if hasattr(upload, "file") else upload.read()

        if lower_name.endswith(".docx"):
            if raw_name.startswith("~$") or raw_name.startswith("."):
                continue
            total_candidate_count += 1
            if total_candidate_count > MAX_BATCH_DOCX_FILES:
                raise HTTPException(
                    status_code=400,
                    detail=f"O lote excede o limite de {MAX_BATCH_DOCX_FILES} arquivos .docx por envio.",
                )
            total_extracted_bytes += len(raw_bytes)
            if total_extracted_bytes > MAX_BATCH_TOTAL_BYTES:
                raise HTTPException(status_code=413, detail="O lote excede o limite total de 150 MB.")
            entries.append((raw_name, raw_bytes))
        elif lower_name.endswith(".zip"):
            if not zipfile.is_zipfile(io.BytesIO(raw_bytes)):
                raise HTTPException(status_code=400, detail=f"O arquivo '{raw_name}' não é um ZIP válido.")
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                for info in zf.infolist():
                    if info.is_dir():
                        continue
                    member_name = info.filename
                    base_name = Path(member_name).name
                    if (
                        "__MACOSX" in member_name
                        or base_name.startswith(".")
                        or base_name.startswith("~$")
                        or not base_name.lower().endswith(".docx")
                    ):
                        continue
                    if total_candidate_count >= MAX_BATCH_DOCX_FILES:
                        raise HTTPException(
                            status_code=400,
                            detail=f"O lote excede o limite de {MAX_BATCH_DOCX_FILES} arquivos .docx por envio.",
                        )
                    total_candidate_count += 1
                    if info.file_size > max_doc_bytes:
                        failed_count += 1
                        results.append({
                            "filename": base_name,
                            "status": "error",
                            "error": f"O arquivo excede o limite máximo permitido de {settings.MAX_DOC_SIZE_MB}MB.",
                        })
                        continue
                    with zf.open(info) as mf:
                        raw = mf.read(max_doc_bytes + 1)
                    if len(raw) > max_doc_bytes:
                        failed_count += 1
                        results.append({
                            "filename": base_name,
                            "status": "error",
                            "error": f"O arquivo excede o limite máximo permitido de {settings.MAX_DOC_SIZE_MB}MB.",
                        })
                        continue
                    total_extracted_bytes += len(raw)
                    if total_extracted_bytes > MAX_BATCH_TOTAL_BYTES:
                        raise HTTPException(status_code=413, detail="O conteúdo extraído do ZIP excede o limite de 150 MB.")
                    entries.append((base_name, raw))
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Formato não suportado em '{raw_name}'. Envie arquivos .docx ou pacotes .zip.",
            )

    if total_candidate_count > MAX_BATCH_DOCX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"O lote excede o limite de {MAX_BATCH_DOCX_FILES} arquivos .docx por envio.",
        )

    if not entries and not results:
        raise HTTPException(
            status_code=400,
            detail="Nenhum arquivo .docx válido foi encontrado nos arquivos enviados.",
        )

    for filename, contents in entries:
        file_token: Optional[str] = None
        extracted_image_files: List[str] = []
        try:
            _validate_docx_bytes(contents)
            extracted = extract_docx_content(contents, filename)
            file_token = extracted["file_token"]
            extracted_image_files = [
                img["filename"]
                for img in extracted.get("extracted_images", [])
                if isinstance(img, dict) and img.get("filename")
            ]
            unique_slug = _resolve_unique_slug(db, dept.id, extracted["suggested_slug"])
            doc = _persist_imported_docx(
                db=db,
                user=user,
                dept=dept,
                category_id=resolved_category_id,
                file_token=file_token,
                title=extracted["suggested_title"] or Path(filename).stem,
                slug=unique_slug,
                content_markdown=extracted.get("markdown", ""),
                change_summary=f"Importação em lote via DOCX ({filename})",
                original_filename=filename,
                action_name="DOCUMENT_IMPORT_DOCX_BATCH",
            )
            imported_count += 1
            results.append({
                "filename": filename,
                "status": "imported",
                "document_id": doc.id,
                "title": doc.title,
                "slug": doc.slug,
                "department_slug": dept.slug,
                "warnings": extracted.get("warnings", []),
            })
        except HTTPException as exc:
            db.rollback()
            if file_token:
                orphan = STORAGE_TEMP_DIR / f"{file_token}.docx"
                if orphan.exists():
                    orphan.unlink(missing_ok=True)
            for img_filename in extracted_image_files:
                img_orphan = STORAGE_MEDIA_DIR / Path(img_filename).name
                if img_orphan.exists():
                    img_orphan.unlink(missing_ok=True)
            failed_count += 1
            results.append({
                "filename": filename,
                "status": "error",
                "error": exc.detail,
            })
        except Exception:
            db.rollback()
            if file_token:
                orphan = STORAGE_TEMP_DIR / f"{file_token}.docx"
                if orphan.exists():
                    orphan.unlink(missing_ok=True)
            for img_filename in extracted_image_files:
                img_orphan = STORAGE_MEDIA_DIR / Path(img_filename).name
                if img_orphan.exists():
                    img_orphan.unlink(missing_ok=True)
            failed_count += 1
            results.append({
                "filename": filename,
                "status": "error",
                "error": "Falha ao processar o arquivo DOCX.",
            })

    return {
        "message": f"Lote processado: {imported_count} importado(s), {failed_count} falha(s).",
        "department_slug": dept.slug,
        "imported_count": imported_count,
        "failed_count": failed_count,
        "items": results,
    }


@api_router.post("/documents/{doc_id}/media")
def upload_document_media(
    doc_id: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Documento não encontrado")
    if not check_document_access(user, doc, "edit", db):
        raise HTTPException(status_code=403, detail="Você não tem permissão para enviar mídia neste documento.")

    if not file or not file.filename:
        raise HTTPException(status_code=400, detail="Arquivo inválido.")

    original_name = Path(file.filename).name
    ext = Path(original_name).suffix.lower()
    is_image = ext in ALLOWED_IMAGE_EXTENSIONS
    if not is_image and ext not in ALLOWED_ATTACHMENT_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Formato não suportado. Envie imagens (.png, .jpg, .webp, .gif) ou anexos (.pdf, .docx, .xlsx, .csv, .txt).",
        )

    contents = file.file.read() if hasattr(file, "file") else file.read()
    size_bytes = len(contents)
    if size_bytes == 0:
        raise HTTPException(status_code=400, detail="O arquivo enviado está vazio.")

    max_mb = settings.MAX_IMAGE_SIZE_MB if is_image else settings.MAX_DOC_SIZE_MB
    if size_bytes > max_mb * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail=f"Arquivo excede o limite máximo de {max_mb} MB.",
        )

    if is_image:
        try:
            with Image.open(io.BytesIO(contents)) as img:
                img.verify()
        except Exception:
            raise HTTPException(
                status_code=400,
                detail="Arquivo de imagem inválido ou corrompido.",
            )

    media_token = uuid.uuid4().hex
    storage_key = f"{media_token}{ext}"
    STORAGE_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    target_path = STORAGE_MEDIA_DIR / storage_key
    target_path.write_bytes(contents)

    sha256_hex = calculate_sha256(contents)
    mime_type = EXTENSION_MIME_MAP[ext]

    media_entry = Media(
        id=media_token,
        document_id=doc.id,
        uploaded_by=user.id,
        original_filename=original_name,
        storage_key=storage_key,
        mime_type=mime_type,
        size_bytes=size_bytes,
        sha256=sha256_hex,
    )
    db.add(media_entry)
    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="MEDIA_UPLOAD",
            target_type="document",
            target_id=doc.id,
            details={"filename": original_name, "storage_key": storage_key, "size_bytes": size_bytes},
        )
    )
    db.commit()
    db.refresh(media_entry)

    return {
        "id": media_entry.id,
        "url": f"/api/media/{media_token}",
        "original_filename": original_name,
        "mime_type": mime_type,
        "size_bytes": size_bytes,
        "is_image": is_image,
    }


@api_router.get("/media/{media_id}")
def serve_media(
    media_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user is None:
        raise HTTPException(status_code=401, detail="Sessão não autenticada.")

    safe_media_id = Path(media_id).name
    if (
        not safe_media_id
        or safe_media_id in (".", "..")
        or not re.fullmatch(r"[A-Za-z0-9._-]+", safe_media_id)
    ):
        raise HTTPException(status_code=400, detail="Identificador de mídia inválido.")

    all_exts = ALLOWED_IMAGE_EXTENSIONS | ALLOWED_ATTACHMENT_EXTENSIONS
    candidate_storage_keys = [f"{safe_media_id}{ext}" for ext in all_exts]

    media_record = (
        db.query(Media)
        .filter(
            or_(
                Media.id == safe_media_id,
                Media.storage_key == safe_media_id,
                Media.storage_key.in_(candidate_storage_keys),
            )
        )
        .first()
    )

    media_root = STORAGE_MEDIA_DIR.resolve()

    if media_record:
        doc = db.query(Document).filter_by(id=media_record.document_id).first()
        if not doc or not check_document_access(user, doc, "view", db):
            raise HTTPException(status_code=403, detail="Sem permissão para acessar esta mídia.")

        file_path = (STORAGE_MEDIA_DIR / media_record.storage_key).resolve()
        if not file_path.is_relative_to(media_root) or not file_path.is_file():
            raise HTTPException(status_code=404, detail="Mídia não encontrada")

        ext = file_path.suffix.lower()
        safe_mime = EXTENSION_MIME_MAP.get(ext, "application/octet-stream")
        if not safe_mime.startswith("image/"):
            return FileResponse(
                path=str(file_path),
                media_type=safe_mime,
                filename=media_record.original_filename,
            )
        return FileResponse(path=str(file_path), media_type=safe_mime)

    # Preview temporário de imagem extraída de DOCX antes da confirmação
    try:
        uuid.UUID(safe_media_id)
        is_valid_uuid = True
    except (ValueError, TypeError):
        is_valid_uuid = False

    if is_valid_uuid and can_user_import_documents(user, db):
        for ext in sorted(ALLOWED_IMAGE_EXTENSIONS):
            candidate_path = (STORAGE_MEDIA_DIR / f"{safe_media_id}{ext}").resolve()
            if candidate_path.is_relative_to(media_root) and candidate_path.is_file():
                return FileResponse(path=str(candidate_path), media_type=EXTENSION_MIME_MAP[ext])

    raise HTTPException(status_code=404, detail="Mídia não encontrada")

# Rota retrocompatível para testes prévios
@api_router.post("/imports/docx-preview")
def docx_preview(
    req: DocxImportRequest,
    user: User = Depends(get_current_user),
):
    return {
        "markdown": f"# {req.filename.replace('.docx', '').title()}\n\n{req.content_sample}",
        "warnings": ["Importação simulada"],
        "original_filename": req.filename
    }

# 5. Auditoria
@api_router.get("/audit-logs")
def get_audit_logs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(user, db)
    trail = list_audit_trail(limit=50, db=db)
    return trail["logs"]

# 6. Governança e Administração de Usuários (Fase 7)
@api_router.get("/admin/users")
def admin_list_users(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(current_user, db)
    return get_all_users_for_admin(db)

@api_router.post("/admin/users")
def admin_create_user(req: AdminCreateUserRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(current_user, db)
    return create_user_by_admin(req, current_user, db)

@api_router.put("/admin/users/{user_id}")
def admin_update_user(user_id: str, req: AdminUpdateUserRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(current_user, db)
    return update_user_by_admin(user_id, req, current_user, db)

@api_router.patch("/admin/users/{user_id}/status")
def admin_toggle_user_status(user_id: str, req: AdminUserStatusRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(current_user, db)
    return toggle_user_active_status(user_id, req.is_active, current_user, db)

@api_router.get("/admin/audit/logs")
def admin_list_audit_logs(
    action: Optional[str] = Query(default=None),
    actor_username: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    require_admin(current_user, db)
    return list_audit_trail(action=action, actor_username=actor_username, limit=limit, offset=offset, db=db)

@api_router.get("/admin/audit/export/csv")
def admin_export_audit_csv(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(current_user, db)
    return generate_audit_csv_export(db)


@api_router.get("/admin/departments")
def admin_list_departments(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(current_user, db)
    return list_departments_for_admin(db)


@api_router.post("/admin/departments")
def admin_create_department(
    req: AdminDepartmentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(current_user, db)
    return create_department_by_admin(req, current_user, db)


@api_router.put("/admin/departments/{dept_id}")
def admin_update_department(
    dept_id: str,
    req: AdminDepartmentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(current_user, db)
    return update_department_by_admin(dept_id, req, current_user, db)


@api_router.get("/admin/categories")
def admin_list_categories(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_admin(current_user, db)
    return list_categories_for_admin(db)


@api_router.post("/admin/categories")
def admin_create_category(
    req: AdminCategoryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(current_user, db)
    return create_category_by_admin(req, current_user, db)


@api_router.put("/admin/categories/{cat_id}")
def admin_update_category(
    cat_id: str,
    req: AdminCategoryUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(current_user, db)
    return update_category_by_admin(cat_id, req, current_user, db)


@api_router.delete("/admin/categories/{cat_id}")
def admin_delete_category(
    cat_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_admin(current_user, db)
    return delete_category_by_admin(cat_id, current_user, db)
