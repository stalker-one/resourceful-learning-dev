"""The hub's resources, their documents and the chunks generation reads (#399).

The curriculum tables hold the tree; these hold what is actually taught against it. A worksheet
was written from six strings — key stage, year, subject, unit, topic — and the model's own
recall, which is why questions drifted from the curriculum. These tables are the mirror of the
hub's published worksheets and lesson slides, and their text is what the prompt now carries.

Revision ID: 0006
Revises: 0005
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: None = None
depends_on: None = None


def upgrade() -> None:
    op.create_table(
        "rh_resources",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("title", sa.String(length=1000), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("resource_type", sa.String(length=64), nullable=False),
        sa.Column("key_stage_code", sa.String(length=32)),
        sa.Column("year_group_code", sa.String(length=64)),
        sa.Column("subject_name", sa.String(length=200)),
        sa.Column("unit_title", sa.String(length=500)),
        sa.Column("topic_title", sa.String(length=500)),
        sa.Column("topic_id", sa.Integer()),
        sa.Column("unit_id", sa.Integer()),
        sa.Column("file_url", sa.Text()),
        sa.Column("youtube_url", sa.Text()),
        sa.Column("external_url", sa.Text()),
        sa.Column("raw", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("synced_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_rh_resources_resource_type", "rh_resources", ["resource_type"])
    op.create_index("ix_rh_resources_key_stage_code", "rh_resources", ["key_stage_code"])
    op.create_index("ix_rh_resources_year_group_code", "rh_resources", ["year_group_code"])
    op.create_index("ix_rh_resources_topic_id", "rh_resources", ["topic_id"])
    op.create_index("ix_rh_resources_unit_id", "rh_resources", ["unit_id"])
    op.create_index(
        "ix_rh_resources_placement",
        "rh_resources",
        ["key_stage_code", "year_group_code", "subject_name"],
    )

    op.create_table(
        "rh_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "resource_id",
            sa.Integer(),
            sa.ForeignKey("rh_resources.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("content_type", sa.String(length=128)),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="indexed"),
        sa.Column("detail", sa.Text()),
        sa.Column("characters", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_rh_documents_resource_id", "rh_documents", ["resource_id"])
    op.create_index("ix_rh_documents_status", "rh_documents", ["status"])

    op.create_table(
        "rh_document_chunks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "document_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("rh_documents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "resource_id",
            sa.Integer(),
            sa.ForeignKey("rh_resources.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("ordinal", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("topic_id", sa.Integer()),
        sa.Column("unit_id", sa.Integer()),
    )
    op.create_index("ix_rh_document_chunks_document_id", "rh_document_chunks", ["document_id"])
    op.create_index("ix_rh_document_chunks_resource_id", "rh_document_chunks", ["resource_id"])
    op.create_index("ix_rh_document_chunks_topic_id", "rh_document_chunks", ["topic_id"])
    op.create_index("ix_rh_document_chunks_unit_id", "rh_document_chunks", ["unit_id"])
    op.create_index("ix_rh_chunks_topic_ordinal", "rh_document_chunks", ["topic_id", "ordinal"])


def downgrade() -> None:
    op.drop_table("rh_document_chunks")
    op.drop_table("rh_documents")
    op.drop_table("rh_resources")
