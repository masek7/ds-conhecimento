from typing import Optional, List
from sqlalchemy.orm import Session
from app.models.entities import User, Document, DocumentPermission, UserRoleAssignment, Role, Permission

def get_user_effective_permissions(user: User, db: Session) -> dict:
    """Retorna papéis globais e departamentais do usuário"""
    assignments: List[UserRoleAssignment] = db.query(UserRoleAssignment).filter_by(user_id=user.id).all()
    global_roles = []
    department_roles = {}  # dept_id -> list of role names

    for a in assignments:
        role = db.query(Role).filter_by(id=a.role_id).first()
        if not role:
            continue
        if a.department_id is None:
            global_roles.append(role.name)
        else:
            if a.department_id not in department_roles:
                department_roles[a.department_id] = []
            department_roles[a.department_id].append(role.name)

    is_admin = "Administrador" in global_roles
    return {
        "is_admin": is_admin,
        "global_roles": global_roles,
        "department_roles": department_roles
    }

def check_document_access(user: User, document: Document, action: str, db: Session) -> bool:
    """
    Avalia acesso com base na precedência aprovada no ADR-005:
    1. Deny explícito por documento
    2. Allow explícito por documento
    3. Papel Departamental (no departamento do documento)
    4. Papel Global
    5. Negação Padrão (Deny-by-default)
    """
    # 1. Deny explícito por documento
    explicit_deny = db.query(DocumentPermission).filter(
        DocumentPermission.document_id == document.id,
        DocumentPermission.effect == "deny",
        (DocumentPermission.user_id == user.id) |
        (DocumentPermission.department_id.in_([m.department_id for m in user.departments]))
    ).first()

    if explicit_deny:
        return False

    # 2. Allow explícito por documento
    explicit_allow = db.query(DocumentPermission).filter(
        DocumentPermission.document_id == document.id,
        DocumentPermission.effect == "allow",
        DocumentPermission.user_id == user.id
    ).first()

    if explicit_allow:
        return True

    # Obter papéis
    perms_info = get_user_effective_permissions(user, db)

    # Administrador Global tem permissão total
    if perms_info["is_admin"]:
        return True

    # 3. Papel Departamental (ou Editor Global com vínculo ao departamento / sem restrição)
    dept_roles = perms_info["department_roles"].get(document.department_id, [])
    is_dept_member = any(m.department_id == document.department_id for m in user.departments)
    has_global_editor = "Editor" in perms_info["global_roles"]
    if (
        "Gestor de Departamento" in dept_roles
        or "Editor" in dept_roles
        or (has_global_editor and (is_dept_member or not user.departments))
    ):
        if action in ["view", "edit", "create", "publish", "delete", "comment", "archive"]:
            return True

    # 4. Papel Global
    if "Leitor" in perms_info["global_roles"] or "Editor" in perms_info["global_roles"]:
        # Leitor (ou Editor fora do seu departamento) só vê e comenta documentos publicados
        if action == "view" and document.status == "published":
            return True
        if action == "comment" and document.status == "published":
            return True

    # 5. Negação padrão
    return False
