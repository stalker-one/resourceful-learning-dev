"""flashcards: tell a unit's pooled deck apart from a topic's

The seeder can now write one deck per unit as well as one per topic (#1040). Both are filed
under a hub id, and the two id spaces are separate tables — unit 42 and topic 42 are different
things — so without a discriminator a unit deck and a topic deck could collide in the pool and
serve each other's cards.

Everything already in the pool was seeded per topic, which is why the default is `topic` and why
this needs no backfill beyond the server default.

Revision ID: 0009
Revises: 0008
Create Date: 2026-11-20
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for table in ("flashcard_cards", "flashcard_seed_topics"):
        op.add_column(
            table,
            sa.Column("scope", sa.String(8), nullable=False, server_default="topic"),
        )

    # The uniqueness that stops a card being stored twice has to include the scope, or a unit
    # deck and a topic deck sharing an id would be treated as the same deck.
    op.drop_index("ix_flashcard_cards_unique", table_name="flashcard_cards")
    op.create_index(
        "ix_flashcard_cards_unique",
        "flashcard_cards",
        ["scope", "topic_id", "year_group", "prompt_version", "card_id"],
        unique=True,
    )
    op.drop_index("ix_flashcard_cards_pool", table_name="flashcard_cards")
    op.create_index(
        "ix_flashcard_cards_pool",
        "flashcard_cards",
        ["scope", "topic_id", "year_group", "band", "style", "prompt_version"],
    )


def downgrade() -> None:
    op.drop_index("ix_flashcard_cards_pool", table_name="flashcard_cards")
    op.create_index(
        "ix_flashcard_cards_pool",
        "flashcard_cards",
        ["topic_id", "year_group", "band", "style", "prompt_version"],
    )
    op.drop_index("ix_flashcard_cards_unique", table_name="flashcard_cards")
    op.create_index(
        "ix_flashcard_cards_unique",
        "flashcard_cards",
        ["topic_id", "year_group", "prompt_version", "card_id"],
        unique=True,
    )
    for table in ("flashcard_cards", "flashcard_seed_topics"):
        op.drop_column(table, "scope")
