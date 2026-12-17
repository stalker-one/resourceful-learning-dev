"""worksheets: a sheet may cover a whole unit, not only a topic

Worksheet Builder could only be asked for one topic, so a teacher wanting a sheet on fractions
had to pick one sixth of fractions and repeat the whole thing five more times (#1109). A unit is
a complete answer — end-of-half-term revision is the normal case.

`topic_id` therefore becomes nullable, and `unit_id` is recorded alongside it so a unit-level
sheet can be found at all. Every row already stored is a topic sheet, so the backfill is to read
the unit out of the request each row already carries; nothing is lost if that is absent, because
the old lookup was by topic and those rows still have their topic.

The topic index is replaced by one leading on the unit: a whole-unit sheet has no topic to look
up by, and a topic sheet now records both.

Revision ID: 0010
Revises: 0009
Create Date: 2026-11-23
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("worksheet_documents", sa.Column("unit_id", sa.Integer(), nullable=True))
    op.alter_column("worksheet_documents", "topic_id", existing_type=sa.Integer(), nullable=True)

    """
    Fill the unit in from the request each row already stores.

    The request is the `WorksheetInput` the sheet was generated from, so its `curriculum.unitId`
    is the unit the teacher actually picked. It is camelCase on the way in and may be absent on
    older rows, which is why this is a best-effort update rather than a NOT NULL backfill.
    """
    op.execute(
        """
        UPDATE worksheet_documents
           SET unit_id = NULLIF(request #>> '{curriculum,unitId}', '')::int
         WHERE unit_id IS NULL
           AND request #>> '{curriculum,unitId}' ~ '^[0-9]+$'
        """
    )

    op.drop_index("ix_worksheet_documents_topic", table_name="worksheet_documents")
    op.create_index(
        "ix_worksheet_documents_unit_topic",
        "worksheet_documents",
        ["unit_id", "topic_id"],
    )

    """
    Test Me in 5 keeps a pool of questions keyed on the topic, so a whole-unit test needs the
    same discriminator the flashcard pool got in 0009: unit 42 and topic 42 are rows in different
    tables, and without `scope` a unit test and a topic test would serve each other's questions.

    Everything already pooled was written for a topic, which is why the default is `topic` and
    why no backfill is needed beyond the server default.
    """
    op.add_column(
        "test_me_questions",
        sa.Column("scope", sa.String(length=16), nullable=False, server_default="topic"),
    )
    op.drop_index("ix_test_me_questions_pool", table_name="test_me_questions")
    op.drop_index("ix_test_me_questions_unique", table_name="test_me_questions")
    op.create_index(
        "ix_test_me_questions_pool",
        "test_me_questions",
        ["scope", "topic_id", "band", "prompt_version"],
    )
    op.create_index(
        "ix_test_me_questions_unique",
        "test_me_questions",
        ["scope", "topic_id", "prompt_version", "question_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_test_me_questions_unique", table_name="test_me_questions")
    op.drop_index("ix_test_me_questions_pool", table_name="test_me_questions")
    # Unit-pooled questions cannot be told apart from topic ones once `scope` is gone, and
    # leaving them would let a topic test serve a whole unit's questions.
    op.execute("DELETE FROM test_me_questions WHERE scope = 'unit'")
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
    op.drop_column("test_me_questions", "scope")

    op.drop_index("ix_worksheet_documents_unit_topic", table_name="worksheet_documents")
    op.create_index("ix_worksheet_documents_topic", "worksheet_documents", ["topic_id"])

    """
    Going back needs every row to have a topic again, and a whole-unit sheet has none. Those rows
    cannot be represented by the old schema at all, so they are removed rather than given a
    made-up topic id that would point at somebody else's topic.
    """
    op.execute("DELETE FROM worksheet_documents WHERE topic_id IS NULL")
    op.alter_column("worksheet_documents", "topic_id", existing_type=sa.Integer(), nullable=False)
    op.drop_column("worksheet_documents", "unit_id")
