"""Simplify document statuses (remove in_review) and roles (remove Revisor, empower Editor)

Revision ID: 0004_simplify_roles_and_statuses
Revises: 0003_document_drafts
Create Date: 2026-11-16
"""
from alembic import op
import sqlalchemy as sa


revision = "0004_simplify_roles_and_statuses"
down_revision = "0003_document_drafts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # 1. Converte documentos e rascunhos em 'in_review' para 'draft'
    if "documents" in existing_tables:
        bind.execute(sa.text("UPDATE documents SET status = 'draft' WHERE status = 'in_review'"))
    if "document_drafts" in existing_tables:
        bind.execute(sa.text("UPDATE document_drafts SET status = 'draft' WHERE status = 'in_review'"))

    # 2. Migra vínculos de 'Revisor' / 'Gestor de Departamento' para 'Editor' e remove papel 'Revisor'
    if "roles" in existing_tables and "user_role_assignments" in existing_tables:
        editor_row = bind.execute(
            sa.text("SELECT id FROM roles WHERE name = 'Editor' LIMIT 1")
        ).fetchone()
        revisor_row = bind.execute(
            sa.text("SELECT id FROM roles WHERE name = 'Revisor' LIMIT 1")
        ).fetchone()

        if editor_row and revisor_row:
            bind.execute(
                sa.text(
                    "UPDATE user_role_assignments SET role_id = :editor_id WHERE role_id = :revisor_id"
                ),
                {"editor_id": editor_row[0], "revisor_id": revisor_row[0]},
            )
        if revisor_row:
            if "role_permissions" in existing_tables:
                bind.execute(
                    sa.text("DELETE FROM role_permissions WHERE role_id = :revisor_id"),
                    {"revisor_id": revisor_row[0]},
                )
            bind.execute(
                sa.text("DELETE FROM roles WHERE id = :revisor_id"),
                {"revisor_id": revisor_row[0]},
            )


def downgrade() -> None:
    pass
