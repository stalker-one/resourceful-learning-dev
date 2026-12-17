"""resource hub mirror: rh_* curriculum tables and sync runs

Revision ID: 0002
Revises: 0001
Create Date: 2026-09-19
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NOW = sa.func.now()
EMPTY_OBJECT = sa.text("'{}'::jsonb")
EMPTY_ARRAY = sa.text("'[]'::jsonb")


def _synced_at() -> sa.Column[sa.DateTime]:
    return sa.Column("synced_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW)


def upgrade() -> None:
    op.create_table(
        "rh_keystages",
        sa.Column("code", sa.String(32), primary_key=True),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("raw", postgresql.JSONB(), nullable=False, server_default=EMPTY_OBJECT),
        _synced_at(),
    )

    op.create_table(
        "rh_year_groups",
        sa.Column("code", sa.String(32), primary_key=True),
        sa.Column(
            "key_stage_code",
            sa.String(32),
            sa.ForeignKey("rh_keystages.code", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("raw", postgresql.JSONB(), nullable=False, server_default=EMPTY_OBJECT),
        _synced_at(),
    )
    op.create_index("ix_rh_year_groups_key_stage", "rh_year_groups", ["key_stage_code"])

    op.create_table(
        "rh_subjects",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("slug", sa.String(160)),
        sa.Column("raw", postgresql.JSONB(), nullable=False, server_default=EMPTY_OBJECT),
        _synced_at(),
    )

    op.create_table(
        "rh_units",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column(
            "subject_id",
            sa.Integer(),
            sa.ForeignKey("rh_subjects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("raw", postgresql.JSONB(), nullable=False, server_default=EMPTY_OBJECT),
        _synced_at(),
    )
    op.create_index("ix_rh_units_subject", "rh_units", ["subject_id"])

    op.create_table(
        "rh_topics",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column(
            "unit_id",
            sa.Integer(),
            sa.ForeignKey("rh_units.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("objectives", postgresql.JSONB(), nullable=False, server_default=EMPTY_ARRAY),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("raw", postgresql.JSONB(), nullable=False, server_default=EMPTY_OBJECT),
        _synced_at(),
    )
    op.create_index("ix_rh_topics_unit", "rh_topics", ["unit_id"])

    op.create_table(
        "rh_availability",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "key_stage_code",
            sa.String(32),
            sa.ForeignKey("rh_keystages.code", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "year_group_code",
            sa.String(32),
            sa.ForeignKey("rh_year_groups.code", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "subject_id",
            sa.Integer(),
            sa.ForeignKey("rh_subjects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("unit_id", sa.Integer(), sa.ForeignKey("rh_units.id", ondelete="CASCADE")),
        _synced_at(),
        sa.UniqueConstraint(
            "key_stage_code",
            "year_group_code",
            "subject_id",
            "unit_id",
            name="ux_rh_availability_edge",
            postgresql_nulls_not_distinct=True,
        ),
    )
    op.create_index(
        "ix_rh_availability_lookup",
        "rh_availability",
        ["key_stage_code", "year_group_code", "subject_id"],
    )

    op.create_table(
        "rh_sync_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("job", sa.String(32), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="running"),
        sa.Column("trigger", sa.String(16), nullable=False, server_default="schedule"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=NOW),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.Column("counts", postgresql.JSONB(), nullable=False, server_default=EMPTY_OBJECT),
        sa.Column("error", sa.Text()),
    )
    op.create_index("ix_rh_sync_runs_job_started", "rh_sync_runs", ["job", "started_at"])


def downgrade() -> None:
    op.drop_table("rh_sync_runs")
    op.drop_table("rh_availability")
    op.drop_table("rh_topics")
    op.drop_table("rh_units")
    op.drop_table("rh_subjects")
    op.drop_table("rh_year_groups")
    op.drop_table("rh_keystages")
