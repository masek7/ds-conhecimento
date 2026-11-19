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

ACTION_PERMISSION_MAP = {
    "view": "doc.view",
    "edit": "doc.edit",
    "create": "doc.create",
    "publish": "doc.publish",
    "delete": "doc.delete",
    "comment": "doc.comment",
    "archive": "doc.archive",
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
    mapped_key = ACTION_PERMISSION_MAP.get(action, action)
    matching_keys = list({mapped_key, action, "*", "admin.all"})
    user_dept_ids = [m.department_id for m in user.departments]

    # 1. Deny explícito por documento (filtrado pela ação/permissão)
    deny_target_filter = DocumentPermission.user_id == user.id
    if user_dept_ids:
        deny_target_filter = deny_target_filter | DocumentPermission.department_id.in_(user_dept_ids)

    explicit_deny = db.query(DocumentPermission).filter(
        DocumentPermission.document_id == document.id,
        DocumentPermission.effect == "deny",
        DocumentPermission.permission_key.in_(matching_keys),
        deny_target_filter,
    ).first()

    if explicit_deny:
        return False

    # 2. Allow explícito por documento (filtrado pela ação/permissão)
    explicit_allow = db.query(DocumentPermission).filter(
        DocumentPermission.document_id == document.id,
        DocumentPermission.effect == "allow",
        DocumentPermission.permission_key.in_(matching_keys),
        DocumentPermission.user_id == user.id,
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

    if "Leitor" in dept_roles and action in ("view", "comment") and document.status == "published":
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
