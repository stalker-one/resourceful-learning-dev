"""worksheet builder: worksheet_documents

Revision ID: 0003
Revises: 0002
Create Date: 2026-09-20
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "worksheet_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", sa.String(64)),
        sa.Column("school_id", sa.String(64)),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("tool_version", sa.String(16), nullable=False),
        sa.Column("request", postgresql.JSONB(), nullable=False),
        sa.Column("document", postgresql.JSONB(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index(
        "ix_worksheet_documents_user_created", "worksheet_documents", ["user_id", "created_at"]
    )
    op.create_index("ix_worksheet_documents_topic", "worksheet_documents", ["topic_id"])


def downgrade() -> None:
    op.drop_table("worksheet_documents")
