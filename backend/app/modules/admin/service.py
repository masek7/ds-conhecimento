import io
import csv
from typing import Optional, List, Dict, Any
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session
from fastapi import HTTPException, Response

from app.core.security import hash_password
from app.models.entities import (
    User, Department, DepartmentMembership, Role,
    UserRoleAssignment, AuditLog, Category, Document
)
from app.modules.importer.service import slugify
from app.modules.permissions.service import get_user_effective_permissions


# ============================================================================
# Schemas
# ============================================================================
class AdminCreateUserRequest(BaseModel):
    username: str
    display_name: str
    email: Optional[str] = None
    password: str
    is_active: bool = True
    global_role: Optional[str] = "Leitor"
    role_name: Optional[str] = None
    is_admin: Optional[bool] = None
    departments: Optional[List[str]] = []
    department_ids: Optional[List[str]] = None
    department_roles: Optional[Dict[str, str]] = {}
    department_role_name: Optional[str] = None


class AdminUpdateUserRequest(BaseModel):
    display_name: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    is_active: Optional[bool] = None
    global_role: Optional[str] = None
    role_name: Optional[str] = None
    is_admin: Optional[bool] = None
    departments: Optional[List[str]] = None
    department_ids: Optional[List[str]] = None
    department_roles: Optional[Dict[str, str]] = None
    department_role_name: Optional[str] = None


class AdminUserStatusRequest(BaseModel):
    is_active: bool


class AdminDepartmentCreateRequest(BaseModel):
    name: str
    slug: Optional[str] = None
    description: Optional[str] = None
    is_active: bool = True


class AdminDepartmentUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class AdminCategoryCreateRequest(BaseModel):
    name: str
    slug: Optional[str] = None
    department_id: Optional[str] = None


class AdminCategoryUpdateRequest(BaseModel):
    name: Optional[str] = None
    department_id: Optional[str] = None


# ============================================================================
# Business Logic
# ============================================================================
def require_admin(user: User, db: Session):
    """Garante que o usuário autenticado possua privilégios globais de Administrador."""
    perms = get_user_effective_permissions(user, db)
    if not perms["is_admin"]:
        raise HTTPException(
            status_code=403,
            detail="Acesso negado. Apenas administradores do sistema podem executar operações de governança."
        )


def format_user_detail(u: User, db: Session) -> Dict[str, Any]:
    perms = get_user_effective_permissions(u, db)
    depts = [m.department.name for m in u.departments if m.department]
    dept_slugs = [m.department.slug for m in u.departments if m.department]
    dept_ids = [m.department.id for m in u.departments if m.department]
    dept_objs = [
        {"id": m.department.id, "name": m.department.name, "slug": m.department.slug}
        for m in u.departments if m.department
    ]
    return {
        "id": u.id,
        "username": u.username,
        "display_name": u.display_name,
        "email": u.email,
        "is_active": u.is_active,
        "created_at": u.created_at.strftime("%d/%m/%Y %H:%M") if u.created_at else None,
        "departments": depts,
        "department_slugs": dept_slugs,
        "department_ids": dept_ids,
        "department_objects": dept_objs,
        "is_admin": perms["is_admin"],
        "global_roles": perms["global_roles"],
        "department_roles": perms["department_roles"]
    }


def get_all_users_for_admin(db: Session) -> List[Dict[str, Any]]:
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [format_user_detail(u, db) for u in users]


def _count_other_active_admins(exclude_user_id: str, db: Session) -> int:
    admin_role = db.query(Role).filter(func.lower(Role.name) == "administrador").first()
    if not admin_role:
        return 0
    return (
        db.query(User.id)
        .join(UserRoleAssignment, UserRoleAssignment.user_id == User.id)
        .filter(
            User.id != exclude_user_id,
            User.is_active == True,  # noqa: E712
            UserRoleAssignment.role_id == admin_role.id,
            UserRoleAssignment.department_id.is_(None),
        )
        .distinct()
        .count()
    )


def _sanitize_csv_cell(value: Any) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


def create_user_by_admin(req: AdminCreateUserRequest, current_user: User, db: Session) -> Dict[str, Any]:
    username_clean = req.username.strip().lower()
    if not username_clean:
        raise HTTPException(status_code=400, detail="Nome de usuário obrigatório.")

    display_name_clean = req.display_name.strip()
    if not display_name_clean:
        raise HTTPException(status_code=400, detail="Nome de exibição obrigatório.")

    if not req.password or not req.password.strip():
        raise HTTPException(status_code=400, detail="Senha obrigatória.")

    # Verifica duplicidade
    existing = db.query(User).filter(User.username == username_clean).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"O usuário '{username_clean}' já existe.")

    if req.email:
        existing_email = db.query(User).filter(User.email == req.email.strip().lower()).first()
        if existing_email:
            raise HTTPException(status_code=400, detail=f"O e-mail '{req.email.strip()}' já está em uso.")

    # Normalização de campos alternativos
    effective_global_role = req.global_role
    if req.is_admin:
        effective_global_role = "Administrador"
    elif req.role_name and (not effective_global_role or effective_global_role == "Leitor"):
        effective_global_role = req.role_name

    effective_departments = req.departments if req.departments is not None else []
    if req.department_ids:
        effective_departments = list(set(effective_departments + req.department_ids))

    effective_dept_roles = req.department_roles if req.department_roles is not None else {}
    if req.department_role_name and effective_departments and not effective_dept_roles:
        effective_dept_roles = {d_k: req.department_role_name for d_k in effective_departments}

    # Validação antecipada de papéis para rejeitar papéis desconhecidos com HTTP 400
    resolved_global_role = None
    if effective_global_role and effective_global_role.strip():
        resolved_global_role = db.query(Role).filter(
            func.lower(Role.name) == func.lower(effective_global_role.strip())
        ).first()
        if not resolved_global_role:
            raise HTTPException(
                status_code=400,
                detail=f"Papel global desconhecido: '{effective_global_role}'.",
            )

    resolved_dept_roles = []
    seen_dept_role_pairs = set()
    if effective_dept_roles:
        for dept_key, role_name in effective_dept_roles.items():
            r = db.query(Role).filter(func.lower(Role.name) == func.lower(role_name.strip())).first()
            if not r:
                raise HTTPException(
                    status_code=400,
                    detail=f"Papel departamental desconhecido: '{role_name}'.",
                )
            d = db.query(Department).filter(
                (Department.slug == dept_key) | (Department.id == dept_key) | (Department.name == dept_key)
            ).first()
            if d and (d.id, r.id) not in seen_dept_role_pairs:
                seen_dept_role_pairs.add((d.id, r.id))
                resolved_dept_roles.append((d.id, r.id))

    pwd_hash = hash_password(req.password)
    user = User(
        username=username_clean,
        display_name=display_name_clean,
        email=req.email.strip().lower() if req.email else None,
        password_hash=pwd_hash,
        is_active=req.is_active
    )
    db.add(user)
    db.flush()

    # Atribuição de Departamentos (com deduplicação por department_id)
    added_dept_ids = set()
    for dept_id_or_slug in effective_departments:
        d = db.query(Department).filter(
            (Department.slug == dept_id_or_slug) | (Department.id == dept_id_or_slug) | (Department.name == dept_id_or_slug)
        ).first()
        if d and d.id not in added_dept_ids:
            added_dept_ids.add(d.id)
            db.add(DepartmentMembership(user_id=user.id, department_id=d.id))

    # Atribuição de Papel Global
    if resolved_global_role:
        db.add(UserRoleAssignment(user_id=user.id, role_id=resolved_global_role.id, department_id=None))

    # Atribuição de Papéis Departamentais
    for d_id, r_id in resolved_dept_roles:
        db.add(UserRoleAssignment(user_id=user.id, role_id=r_id, department_id=d_id))

    # Trilha de Auditoria
    audit = AuditLog(
        action="admin.create_user",
        target_type="User",
        target_id=user.id,
        actor_user_id=current_user.id,
        details={
            "created_username": user.username,
            "display_name": user.display_name,
            "global_role": effective_global_role,
            "departments": effective_departments
        }
    )
    db.add(audit)
    db.commit()

    return format_user_detail(user, db)


def update_user_by_admin(user_id: str, req: AdminUpdateUserRequest, current_user: User, db: Session) -> Dict[str, Any]:
    user = db.query(User).filter_by(id=user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Colaborador não encontrado.")

    if user.id == current_user.id and req.is_active is False:
        raise HTTPException(
            status_code=400,
            detail="Você não pode desativar o seu próprio perfil de administrador.",
        )

    was_admin = get_user_effective_permissions(user, db)["is_admin"]
    if was_admin and req.is_active is False and _count_other_active_admins(user.id, db) == 0:
        raise HTTPException(
            status_code=400,
            detail="Não é possível desativar o último administrador ativo do sistema.",
        )

    effective_depts = req.departments
    if effective_depts is None and req.department_ids is not None:
        effective_depts = req.department_ids

    effective_global_role = req.global_role
    if req.is_admin is True:
        effective_global_role = "Administrador"
    elif req.is_admin is False and effective_global_role is None and not req.role_name:
        effective_global_role = "Leitor"
    elif req.role_name and not effective_global_role:
        effective_global_role = req.role_name

    effective_dept_roles = req.department_roles
    if req.department_role_name and effective_depts and effective_dept_roles is None:
        effective_dept_roles = {d_k: req.department_role_name for d_k in effective_depts}

    # Proteção contra remoção de Administrador de si mesmo ou do último administrador ativo
    if effective_global_role is not None:
        removing_admin = was_admin and effective_global_role.strip().lower() != "administrador"
        if removing_admin:
            if user.id == current_user.id:
                raise HTTPException(
                    status_code=400,
                    detail="Você não pode remover o papel de Administrador do seu próprio perfil.",
                )
            if _count_other_active_admins(user.id, db) == 0:
                raise HTTPException(
                    status_code=400,
                    detail="Não é possível remover o papel de Administrador do último administrador ativo do sistema.",
                )

    # Validação antecipada dos papéis informados
    resolved_global_role = None
    if effective_global_role is not None and effective_global_role.strip():
        resolved_global_role = db.query(Role).filter(
            func.lower(Role.name) == func.lower(effective_global_role.strip())
        ).first()
        if not resolved_global_role:
            raise HTTPException(
                status_code=400,
                detail=f"Papel global desconhecido: '{effective_global_role}'.",
            )

    resolved_dept_roles = []
    if effective_dept_roles is not None:
        seen_dept_role_pairs = set()
        for dept_key, role_name in effective_dept_roles.items():
            r = db.query(Role).filter(func.lower(Role.name) == func.lower(role_name.strip())).first()
            if not r:
                raise HTTPException(
                    status_code=400,
                    detail=f"Papel departamental desconhecido: '{role_name}'.",
                )
            d = db.query(Department).filter(
                (Department.slug == dept_key) | (Department.id == dept_key) | (Department.name == dept_key)
            ).first()
            if d and (d.id, r.id) not in seen_dept_role_pairs:
                seen_dept_role_pairs.add((d.id, r.id))
                resolved_dept_roles.append((d.id, r.id))

    changes = {}
    if req.display_name is not None:
        cleaned_display_name = req.display_name.strip()
        if not cleaned_display_name:
            raise HTTPException(status_code=400, detail="Nome de exibição não pode ser vazio.")
        if cleaned_display_name != user.display_name:
            changes["display_name"] = {"old": user.display_name, "new": cleaned_display_name}
            user.display_name = cleaned_display_name

    if req.email is not None:
        new_email = req.email.strip().lower() if req.email else None
        if new_email != user.email:
            if new_email:
                existing_email = db.query(User).filter(User.email == new_email, User.id != user.id).first()
                if existing_email:
                    raise HTTPException(status_code=400, detail=f"O e-mail '{new_email}' já está em uso.")
            changes["email"] = {"old": user.email, "new": new_email}
            user.email = new_email

    if req.password is not None and req.password.strip():
        user.password_hash = hash_password(req.password.strip())
        changes["password"] = "redefinida"

    if req.is_active is not None and req.is_active != user.is_active:
        changes["is_active"] = {"old": user.is_active, "new": req.is_active}
        user.is_active = req.is_active

    # Atualização de Departamentos (com deduplicação por department_id)
    if effective_depts is not None:
        db.query(DepartmentMembership).filter_by(user_id=user.id).delete()
        added_dept_ids = set()
        for dept_key in effective_depts:
            d = db.query(Department).filter(
                (Department.slug == dept_key) | (Department.id == dept_key) | (Department.name == dept_key)
            ).first()
            if d and d.id not in added_dept_ids:
                added_dept_ids.add(d.id)
                db.add(DepartmentMembership(user_id=user.id, department_id=d.id))
        changes["departments"] = effective_depts

    # Atualização independente de papéis globais vs departamentais
    if effective_global_role is not None:
        db.query(UserRoleAssignment).filter(
            UserRoleAssignment.user_id == user.id,
            UserRoleAssignment.department_id.is_(None),
        ).delete(synchronize_session=False)
        if resolved_global_role:
            db.add(UserRoleAssignment(user_id=user.id, role_id=resolved_global_role.id, department_id=None))
        changes["roles_updated"] = True

    if effective_dept_roles is not None:
        db.query(UserRoleAssignment).filter(
            UserRoleAssignment.user_id == user.id,
            UserRoleAssignment.department_id.isnot(None),
        ).delete(synchronize_session=False)
        for d_id, r_id in resolved_dept_roles:
            db.add(UserRoleAssignment(user_id=user.id, role_id=r_id, department_id=d_id))
        changes["roles_updated"] = True

    # Trilha de Auditoria
    audit = AuditLog(
        action="admin.update_user",
        target_type="User",
        target_id=user.id,
        actor_user_id=current_user.id,
        details={"username": user.username, "changes": changes}
    )
    db.add(audit)
    db.commit()

    return format_user_detail(user, db)


def toggle_user_active_status(user_id: str, is_active: bool, current_user: User, db: Session) -> Dict[str, Any]:
    user = db.query(User).filter_by(id=user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Colaborador não encontrado.")

    if user.id == current_user.id and not is_active:
        raise HTTPException(status_code=400, detail="Você não pode desativar o seu próprio perfil de administrador.")

    user.is_active = is_active

    audit = AuditLog(
        action="admin.toggle_status",
        target_type="User",
        target_id=user.id,
        actor_user_id=current_user.id,
        details={"username": user.username, "new_status": "ativo" if is_active else "inativo"}
    )
    db.add(audit)
    db.commit()

    return {"id": user.id, "username": user.username, "is_active": user.is_active}


def list_audit_trail(
    action: Optional[str] = None,
    actor_username: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    db: Optional[Session] = None
) -> Dict[str, Any]:
    query = db.query(AuditLog)

    if action:
        query = query.filter(AuditLog.action == action)

    if actor_username:
        actor = db.query(User).filter_by(username=actor_username).first()
        if actor:
            query = query.filter(AuditLog.actor_user_id == actor.id)
        else:
            return {"total": 0, "logs": []}

    total = query.count()
    logs = query.order_by(AuditLog.created_at.desc()).offset(offset).limit(limit).all()

    # Mapeia nomes de atores para leitura amigável
    actor_ids = {l.actor_user_id for l in logs if l.actor_user_id}
    actors = {u.id: u.display_name for u in db.query(User).filter(User.id.in_(actor_ids)).all()} if actor_ids else {}

    formatted = []
    for l in logs:
        actor_name = actors.get(l.actor_user_id, "Sistema")
        formatted.append({
            "id": l.id,
            "created_at": l.created_at.strftime("%d/%m/%Y %H:%M:%S") if l.created_at else None,
            "action": l.action,
            "actor": actor_name,
            "target_type": l.target_type,
            "target_id": l.target_id,
            "details": l.details or {}
        })

    return {"total": total, "logs": formatted}


def generate_audit_csv_export(db: Session) -> Response:
    """Gera arquivo CSV RFC 4180 com UTF-8 BOM para auditoria pericial."""
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(1000).all()

    actor_ids = {l.actor_user_id for l in logs if l.actor_user_id}
    actors = {u.id: u.username for u in db.query(User).filter(User.id.in_(actor_ids)).all()} if actor_ids else {}

    output = io.StringIO()
    writer = csv.writer(output, quoting=csv.QUOTE_ALL)

    # Cabeçalho padrão RFC 4180
    writer.writerow(["ID do Log", "Data/Hora (UTC)", "Ação", "Usuário Ator", "Tipo Alvo", "ID Alvo", "Detalhes"])

    for l in logs:
        actor_user = actors.get(l.actor_user_id, "sistema")
        writer.writerow([
            _sanitize_csv_cell(l.id),
            _sanitize_csv_cell(l.created_at.isoformat() if l.created_at else ""),
            _sanitize_csv_cell(l.action),
            _sanitize_csv_cell(actor_user),
            _sanitize_csv_cell(l.target_type or ""),
            _sanitize_csv_cell(l.target_id or ""),
            _sanitize_csv_cell(str(l.details or ""))
        ])

    csv_bytes = output.getvalue().encode("utf-8-sig")

    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=auditoria-ds-conhecimento.csv"
        }
    )


# ============================================================================
# Estrutura Organizacional (Departamentos e Categorias)
# ============================================================================
def _format_department(dept: Department, db: Session) -> Dict[str, Any]:
    doc_count = db.query(Document).filter_by(department_id=dept.id).count()
    cat_count = db.query(Category).filter_by(department_id=dept.id).count()
    return {
        "id": dept.id,
        "name": dept.name,
        "slug": dept.slug,
        "description": dept.description,
        "is_active": dept.is_active,
        "document_count": doc_count,
        "category_count": cat_count,
    }


def list_departments_for_admin(db: Session) -> List[Dict[str, Any]]:
    depts = db.query(Department).order_by(Department.name.asc()).all()
    return [_format_department(d, db) for d in depts]


def create_department_by_admin(
    req: AdminDepartmentCreateRequest,
    current_user: User,
    db: Session,
) -> Dict[str, Any]:
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Nome do departamento é obrigatório.")

    slug_val = slugify(req.slug.strip()) if req.slug and req.slug.strip() else slugify(name)
    if not slug_val:
        raise HTTPException(status_code=400, detail="Slug do departamento inválido.")

    if db.query(Department).filter_by(slug=slug_val).first():
        raise HTTPException(status_code=409, detail=f"Já existe um departamento com o slug '{slug_val}'.")

    dept = Department(
        name=name,
        slug=slug_val,
        description=req.description.strip() if req.description else None,
        is_active=req.is_active,
    )
    db.add(dept)
    db.flush()

    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="DEPARTMENT_CREATE",
        target_type="department",
        target_id=dept.id,
        details={"name": dept.name, "slug": dept.slug},
    ))
    db.commit()
    db.refresh(dept)
    return _format_department(dept, db)


def update_department_by_admin(
    dept_id: str,
    req: AdminDepartmentUpdateRequest,
    current_user: User,
    db: Session,
) -> Dict[str, Any]:
    dept = db.query(Department).filter_by(id=dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Departamento não encontrado.")

    if req.name is not None:
        cleaned = req.name.strip()
        if not cleaned:
            raise HTTPException(status_code=400, detail="Nome do departamento não pode ser vazio.")
        dept.name = cleaned
    if req.description is not None:
        dept.description = req.description.strip() or None
    if req.is_active is not None:
        dept.is_active = req.is_active

    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="DEPARTMENT_UPDATE",
        target_type="department",
        target_id=dept.id,
        details={"name": dept.name, "is_active": dept.is_active},
    ))
    db.commit()
    db.refresh(dept)
    return _format_department(dept, db)


def _format_category(cat: Category, db: Session) -> Dict[str, Any]:
    doc_count = db.query(Document).filter_by(category_id=cat.id).count()
    return {
        "id": cat.id,
        "name": cat.name,
        "slug": cat.slug,
        "department_id": cat.department_id,
        "department_name": cat.department.name if cat.department else "Global",
        "department_slug": cat.department.slug if cat.department else None,
        "document_count": doc_count,
    }


def list_categories_for_admin(db: Session) -> List[Dict[str, Any]]:
    cats = db.query(Category).order_by(Category.name.asc()).all()
    return [_format_category(c, db) for c in cats]


def create_category_by_admin(
    req: AdminCategoryCreateRequest,
    current_user: User,
    db: Session,
) -> Dict[str, Any]:
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Nome da categoria é obrigatório.")

    slug_val = slugify(req.slug.strip()) if req.slug and req.slug.strip() else slugify(name)
    if not slug_val:
        raise HTTPException(status_code=400, detail="Slug da categoria inválido.")

    dept_id = req.department_id or None
    if dept_id:
        dept = db.query(Department).filter_by(id=dept_id).first()
        if not dept:
            raise HTTPException(status_code=404, detail="Departamento vinculado não encontrado.")

    existing = db.query(Category).filter_by(department_id=dept_id, slug=slug_val).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Já existe uma categoria com o slug '{slug_val}' neste escopo.")

    cat = Category(name=name, slug=slug_val, department_id=dept_id)
    db.add(cat)
    db.flush()

    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="CATEGORY_CREATE",
        target_type="category",
        target_id=cat.id,
        details={"name": cat.name, "slug": cat.slug, "department_id": dept_id},
    ))
    db.commit()
    db.refresh(cat)
    return _format_category(cat, db)


def update_category_by_admin(
    cat_id: str,
    req: AdminCategoryUpdateRequest,
    current_user: User,
    db: Session,
) -> Dict[str, Any]:
    cat = db.query(Category).filter_by(id=cat_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Categoria não encontrada.")

    if req.name is not None:
        cleaned = req.name.strip()
        if not cleaned:
            raise HTTPException(status_code=400, detail="Nome da categoria não pode ser vazio.")
        cat.name = cleaned

    if "department_id" in req.model_fields_set:
        new_dept_id = req.department_id or None
        if new_dept_id:
            if not db.query(Department).filter_by(id=new_dept_id).first():
                raise HTTPException(status_code=404, detail="Departamento vinculado não encontrado.")
            if new_dept_id != cat.department_id:
                mismatched_docs = (
                    db.query(Document)
                    .filter(
                        Document.category_id == cat.id,
                        Document.department_id != new_dept_id,
                    )
                    .count()
                )
                if mismatched_docs > 0:
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            f"Não é possível alterar o departamento da categoria pois existem "
                            f"{mismatched_docs} documento(s) vinculado(s) a outro departamento."
                        ),
                    )
        conflict = (
            db.query(Category)
            .filter(Category.department_id == new_dept_id, Category.slug == cat.slug, Category.id != cat.id)
            .first()
        )
        if conflict:
            raise HTTPException(status_code=409, detail=f"Já existe uma categoria com o slug '{cat.slug}' no departamento destino.")
        cat.department_id = new_dept_id

    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="CATEGORY_UPDATE",
        target_type="category",
        target_id=cat.id,
        details={"name": cat.name, "department_id": cat.department_id},
    ))
    db.commit()
    db.refresh(cat)
    return _format_category(cat, db)


def delete_category_by_admin(
    cat_id: str,
    current_user: User,
    db: Session,
) -> Dict[str, Any]:
    cat = db.query(Category).filter_by(id=cat_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Categoria não encontrada.")

    linked_docs = db.query(Document).filter_by(category_id=cat.id).count()
    if linked_docs > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Não é possível excluir a categoria pois existem {linked_docs} documento(s) vinculado(s) a ela.",
        )

    cat_name = cat.name
    db.delete(cat)
    db.add(AuditLog(
        actor_user_id=current_user.id,
        action="CATEGORY_DELETE",
        target_type="category",
        target_id=cat_id,
        details={"name": cat_name},
    ))
    db.commit()
    return {"deleted": True, "id": cat_id}
