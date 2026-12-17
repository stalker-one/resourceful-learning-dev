"""test me in 5: test_me_questions pool

Revision ID: 0004
Revises: 0003
Create Date: 2026-09-23
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "test_me_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("question_id", sa.String(64), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("band", sa.String(16), nullable=False),
        sa.Column("prompt_version", sa.String(64), nullable=False),
        sa.Column("model", sa.String(64), nullable=False, server_default=""),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("times_served", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("times_correct", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index(
        "ix_test_me_questions_pool",
        "test_me_questions",
        ["topic_id", "band", "prompt_version"],
    )
    op.create_index(
        "ix_test_me_questions_unique",
        "test_me_questions",
        ["topic_id", "prompt_version", "question_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_table("test_me_questions")
