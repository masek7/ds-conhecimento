import io
import csv
from typing import Optional, List, Dict, Any
from pydantic import BaseModel
from sqlalchemy.orm import Session
from fastapi import HTTPException, Response

from app.core.security import hash_password
from app.models.entities import (
    User, Department, DepartmentMembership, Role,
    UserRoleAssignment, AuditLog
)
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
    departments: Optional[List[str]] = []
    department_roles: Optional[Dict[str, str]] = {}


class AdminUpdateUserRequest(BaseModel):
    display_name: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    is_active: Optional[bool] = None
    global_role: Optional[str] = None
    departments: Optional[List[str]] = None
    department_roles: Optional[Dict[str, str]] = None


class AdminUserStatusRequest(BaseModel):
    is_active: bool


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
    return {
        "id": u.id,
        "username": u.username,
        "display_name": u.display_name,
        "email": u.email,
        "is_active": u.is_active,
        "created_at": u.created_at.strftime("%d/%m/%Y %H:%M") if u.created_at else None,
        "departments": depts,
        "department_slugs": dept_slugs,
        "is_admin": perms["is_admin"],
        "global_roles": perms["global_roles"],
        "department_roles": perms["department_roles"]
    }


def get_all_users_for_admin(db: Session) -> List[Dict[str, Any]]:
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [format_user_detail(u, db) for u in users]


def create_user_by_admin(req: AdminCreateUserRequest, current_user: User, db: Session) -> Dict[str, Any]:
    username_clean = req.username.strip().lower()
    if not username_clean:
        raise HTTPException(status_code=400, detail="Nome de usuário obrigatório.")

    # Verifica duplicidade
    existing = db.query(User).filter(User.username == username_clean).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"O usuário '{username_clean}' já existe.")

    if req.email:
        existing_email = db.query(User).filter(User.email == req.email.strip().lower()).first()
        if existing_email:
            raise HTTPException(status_code=400, detail=f"O e-mail '{req.email.strip()}' já está em uso.")

    pwd_hash = hash_password(req.password)
    user = User(
        username=username_clean,
        display_name=req.display_name.strip(),
        email=req.email.strip().lower() if req.email else None,
        password_hash=pwd_hash,
        is_active=req.is_active
    )
    db.add(user)
    db.flush()

    # Atribuição de Departamentos
    for dept_id_or_slug in (req.departments or []):
        d = db.query(Department).filter(
            (Department.slug == dept_id_or_slug) | (Department.id == dept_id_or_slug)
        ).first()
        if d:
            db.add(DepartmentMembership(user_id=user.id, department_id=d.id))

    # Atribuição de Papel Global
    if req.global_role:
        role = db.query(Role).filter_by(name=req.global_role).first()
        if role:
            db.add(UserRoleAssignment(user_id=user.id, role_id=role.id, department_id=None))

    # Atribuição de Papéis Departamentais
    if req.department_roles:
        for dept_key, role_name in req.department_roles.items():
            d = db.query(Department).filter(
                (Department.slug == dept_key) | (Department.id == dept_key)
            ).first()
            r = db.query(Role).filter_by(name=role_name).first()
            if d and r:
                db.add(UserRoleAssignment(user_id=user.id, role_id=r.id, department_id=d.id))

    # Trilha de Auditoria
    audit = AuditLog(
        action="admin.create_user",
        target_type="User",
        target_id=user.id,
        actor_user_id=current_user.id,
        details={
            "created_username": user.username,
            "display_name": user.display_name,
            "global_role": req.global_role,
            "departments": req.departments
        }
    )
    db.add(audit)
    db.commit()

    return format_user_detail(user, db)


def update_user_by_admin(user_id: str, req: AdminUpdateUserRequest, current_user: User, db: Session) -> Dict[str, Any]:
    user = db.query(User).filter_by(id=user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Colaborador não encontrado.")

    changes = {}
    if req.display_name is not None and req.display_name.strip() != user.display_name:
        changes["display_name"] = {"old": user.display_name, "new": req.display_name.strip()}
        user.display_name = req.display_name.strip()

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

    # Atualização de Departamentos e Papéis
    if req.departments is not None:
        db.query(DepartmentMembership).filter_by(user_id=user.id).delete()
        for dept_key in req.departments:
            d = db.query(Department).filter(
                (Department.slug == dept_key) | (Department.id == dept_key)
            ).first()
            if d:
                db.add(DepartmentMembership(user_id=user.id, department_id=d.id))
        changes["departments"] = req.departments

    if req.global_role is not None or req.department_roles is not None:
        db.query(UserRoleAssignment).filter_by(user_id=user.id).delete()

        if req.global_role:
            r = db.query(Role).filter_by(name=req.global_role).first()
            if r:
                db.add(UserRoleAssignment(user_id=user.id, role_id=r.id, department_id=None))

        if req.department_roles:
            for dept_key, role_name in req.department_roles.items():
                d = db.query(Department).filter(
                    (Department.slug == dept_key) | (Department.id == dept_key)
                ).first()
                r = db.query(Role).filter_by(name=role_name).first()
                if d and r:
                    db.add(UserRoleAssignment(user_id=user.id, role_id=r.id, department_id=d.id))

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
            l.id,
            l.created_at.isoformat() if l.created_at else "",
            l.action,
            actor_user,
            l.target_type or "",
            l.target_id or "",
            str(l.details or "")
        ])

    csv_content = "\ufeff" + output.getvalue()
    csv_bytes = csv_content.encode("utf-8-sig")

    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=auditoria-ds-conhecimento.csv"
        }
    )
