"""Add document_viewers table for active reader presence

Revision ID: 0002_document_viewers
Revises: 0001_initial_and_locks
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa


revision = "0002_document_viewers"
down_revision = "0001_initial_and_locks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "document_viewers" not in existing_tables:
        op.create_table(
            "document_viewers",
            sa.Column("document_id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["document_id"], ["documents.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("document_id", "user_id"),
        )
        op.create_index("ix_document_viewers_expires_at", "document_viewers", ["expires_at"])


def downgrade() -> None:
    op.drop_index("ix_document_viewers_expires_at", table_name="document_viewers")
    op.drop_table("document_viewers")
