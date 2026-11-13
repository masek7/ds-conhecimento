"""Baseline schema and document edit locks/queue

Revision ID: 0001_initial_and_locks
Revises:
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa


revision = "0001_initial_and_locks"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    # Garante criação das tabelas base se for um banco novo, e adiciona locks/fila em bancos existentes
    from app.core.database import Base
    import app.models.entities  # noqa: F401

    if "users" not in existing_tables:
        Base.metadata.create_all(bind=bind)
        return

    if "document_locks" not in existing_tables:
        op.create_table(
            "document_locks",
            sa.Column("document_id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("locked_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["document_id"], ["documents.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("document_id"),
        )
        op.create_index("ix_document_locks_user_id", "document_locks", ["user_id"])
        op.create_index("ix_document_locks_expires_at", "document_locks", ["expires_at"])

    if "document_edit_queue" not in existing_tables:
        op.create_table(
            "document_edit_queue",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("document_id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["document_id"], ["documents.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("document_id", "user_id", name="uq_edit_queue_doc_user"),
        )
        op.create_index("ix_document_edit_queue_document_id", "document_edit_queue", ["document_id"])
        op.create_index("ix_document_edit_queue_user_id", "document_edit_queue", ["user_id"])
        op.create_index("ix_document_edit_queue_requested_at", "document_edit_queue", ["requested_at"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())
    if "document_edit_queue" in existing_tables:
        op.drop_table("document_edit_queue")
    if "document_locks" in existing_tables:
        op.drop_table("document_locks")
