"""Add document_drafts table to separate working drafts from published versions

Revision ID: 0003_document_drafts
Revises: 0002_document_viewers
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa


revision = "0003_document_drafts"
down_revision = "0002_document_viewers"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "document_drafts" not in existing_tables:
        op.create_table(
            "document_drafts",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("document_id", sa.String(length=36), nullable=False),
            sa.Column("author_user_id", sa.String(length=36), nullable=False),
            sa.Column("base_version_id", sa.String(length=36), nullable=True),
            sa.Column("base_version_number", sa.Integer(), nullable=True),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("content_markdown", sa.Text(), nullable=False),
            sa.Column("change_summary", sa.Text(), nullable=True),
            sa.Column("status", sa.String(length=30), nullable=False, server_default="draft"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["author_user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["base_version_id"], ["document_versions.id"], ondelete="SET NULL"),
            sa.ForeignKeyConstraint(["document_id"], ["documents.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_document_drafts_document_id", "document_drafts", ["document_id"])
        op.create_index("ix_document_drafts_author_user_id", "document_drafts", ["author_user_id"])
        op.create_index("ix_document_drafts_status", "document_drafts", ["status"])

        # Migra eventuais versões de rascunho não publicadas que existiam acima da published_version_id
        rows = bind.execute(
            sa.text(
                """
                SELECT dv.id, dv.document_id, dv.created_by, dv.title_snapshot,
                       dv.content_markdown, dv.change_summary, dv.created_at,
                       pv.id AS pub_id, pv.version_number AS pub_num
                FROM document_versions dv
                JOIN documents d ON d.id = dv.document_id
                LEFT JOIN document_versions pv ON pv.id = d.published_version_id
                WHERE d.published_version_id IS NOT NULL
                  AND pv.version_number IS NOT NULL
                  AND dv.version_number > pv.version_number
                """
            )
        ).fetchall()

        for row in rows:
            bind.execute(
                sa.text(
                    """
                    INSERT INTO document_drafts (
                        id, document_id, author_user_id, base_version_id, base_version_number,
                        title, content_markdown, change_summary, status, created_at, updated_at
                    ) VALUES (
                        :id, :document_id, :author_user_id, :base_version_id, :base_version_number,
                        :title, :content_markdown, :change_summary, 'draft', :created_at, :updated_at
                    )
                    """
                ),
                {
                    "id": row.id,
                    "document_id": row.document_id,
                    "author_user_id": row.created_by,
                    "base_version_id": row.pub_id,
                    "base_version_number": row.pub_num,
                    "title": row.title_snapshot,
                    "content_markdown": row.content_markdown,
                    "change_summary": row.change_summary,
                    "created_at": row.created_at,
                    "updated_at": row.created_at,
                },
            )
            if "comments" in existing_tables:
                bind.execute(
                    sa.text("UPDATE comments SET version_id = NULL WHERE version_id = :id"),
                    {"id": row.id},
                )
            if "media" in existing_tables:
                bind.execute(
                    sa.text("UPDATE media SET created_in_version_id = NULL WHERE created_in_version_id = :id"),
                    {"id": row.id},
                )
            bind.execute(
                sa.text("DELETE FROM document_versions WHERE id = :id"),
                {"id": row.id},
            )


def downgrade() -> None:
    op.drop_index("ix_document_drafts_status", table_name="document_drafts")
    op.drop_index("ix_document_drafts_author_user_id", table_name="document_drafts")
    op.drop_index("ix_document_drafts_document_id", table_name="document_drafts")
    op.drop_table("document_drafts")
