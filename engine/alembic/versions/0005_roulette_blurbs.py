"""revision roulette: roulette_blurbs cache

Revision ID: 0005
Revises: 0004
Create Date: 2026-09-24
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "roulette_blurbs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("prompt_version", sa.String(64), nullable=False),
        sa.Column("blurb", sa.Text(), nullable=False),
        sa.Column("model", sa.String(64), nullable=False, server_default=""),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index(
        "ix_roulette_blurbs_topic",
        "roulette_blurbs",
        ["topic_id", "prompt_version"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_roulette_blurbs_topic", table_name="roulette_blurbs")
    op.drop_table("roulette_blurbs")
