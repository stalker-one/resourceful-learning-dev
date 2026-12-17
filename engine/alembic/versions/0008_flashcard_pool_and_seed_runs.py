"""flashcards: the seeded card pool, and a resumable record of the runs that fill it

Revision ID: 0008
Revises: 0007
Create Date: 2026-11-17
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "flashcard_cards",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("card_id", sa.String(64), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("year_group", sa.String(48), nullable=False, server_default=""),
        sa.Column("band", sa.String(16), nullable=False),
        sa.Column("style", sa.String(24), nullable=False),
        sa.Column("prompt_version", sa.String(64), nullable=False),
        sa.Column("model", sa.String(64), nullable=False, server_default=""),
        sa.Column("deck_title", sa.String(255), nullable=False, server_default=""),
        sa.Column("cover_key", sa.String(64)),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("times_served", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index(
        "ix_flashcard_cards_pool",
        "flashcard_cards",
        ["topic_id", "year_group", "band", "style", "prompt_version"],
    )
    # A topic taught in two years is two pools, so the uniqueness carries the year group.
    op.create_index(
        "ix_flashcard_cards_unique",
        "flashcard_cards",
        ["topic_id", "year_group", "prompt_version", "card_id"],
        unique=True,
    )

    op.create_table(
        "flashcard_seed_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("filters", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("prompt_version", sa.String(64), nullable=False, server_default=""),
        sa.Column("status", sa.String(16), nullable=False, server_default="running"),
        sa.Column("topics_total", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("topics_done", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("topics_failed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cards_written", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("covers_written", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
    )

    op.create_table(
        "flashcard_seed_topics",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("run_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("key_stage", sa.String(32), nullable=False, server_default=""),
        sa.Column("year_group", sa.String(48), nullable=False, server_default=""),
        sa.Column("subject", sa.String(128), nullable=False, server_default=""),
        sa.Column("unit", sa.String(255), nullable=False, server_default=""),
        sa.Column("topic", sa.String(255), nullable=False, server_default=""),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cards_written", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cover_key", sa.String(64)),
        sa.Column("error", sa.Text()),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index(
        "ix_flashcard_seed_topics_run", "flashcard_seed_topics", ["run_id", "status"]
    )
    op.create_index(
        "ix_flashcard_seed_topics_topic", "flashcard_seed_topics", ["topic_id", "year_group"]
    )


def downgrade() -> None:
    op.drop_index("ix_flashcard_seed_topics_topic", table_name="flashcard_seed_topics")
    op.drop_index("ix_flashcard_seed_topics_run", table_name="flashcard_seed_topics")
    op.drop_table("flashcard_seed_topics")
    op.drop_table("flashcard_seed_runs")
    op.drop_index("ix_flashcard_cards_unique", table_name="flashcard_cards")
    op.drop_index("ix_flashcard_cards_pool", table_name="flashcard_cards")
    op.drop_table("flashcard_cards")
