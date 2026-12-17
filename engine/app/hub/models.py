"""The Resource Hub mirror (ADR-0002): ``rh_*`` tables, one per level of the curriculum tree.

Key stages and year groups are identified by the **codes** the hub uses in its query parameters
(``keyStage=KS4``, ``yearGroup=Year 10``); subjects, units and topics by their hub integer ids.
Every row keeps the hub's untouched object in ``raw`` so a field we did not model is never lost
when the hub's shape turns out richer than expected, and ``synced_at`` marks the run that last
saw it — pruning deletes whatever the latest successful run did not touch.

Tool-facing reads go through the ``/curriculum/*`` API (#42); tools never query these tables
directly.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.models import _utcnow


class RhKeyStage(Base):
    __tablename__ = "rh_keystages"

    code: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    raw: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )


class RhYearGroup(Base):
    __tablename__ = "rh_year_groups"

    code: Mapped[str] = mapped_column(String(32), primary_key=True)
    key_stage_code: Mapped[str] = mapped_column(
        String(32), ForeignKey("rh_keystages.code", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    raw: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )

    __table_args__ = (Index("ix_rh_year_groups_key_stage", "key_stage_code"),)


class RhSubject(Base):
    __tablename__ = "rh_subjects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str | None] = mapped_column(String(160))
    raw: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )


class RhUnit(Base):
    __tablename__ = "rh_units"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    subject_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("rh_subjects.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    raw: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )

    __table_args__ = (Index("ix_rh_units_subject", "subject_id"),)


class RhTopic(Base):
    __tablename__ = "rh_topics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    unit_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("rh_units.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    # Learning objectives as the hub lists them; the generation context (#46) reads these.
    objectives: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    raw: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )

    __table_args__ = (Index("ix_rh_topics_unit", "unit_id"),)


class RhAvailability(Base):
    """Which subjects (``unit_id`` NULL) and units are offered for a (key stage, year group)."""

    __tablename__ = "rh_availability"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    key_stage_code: Mapped[str] = mapped_column(
        String(32), ForeignKey("rh_keystages.code", ondelete="CASCADE"), nullable=False
    )
    year_group_code: Mapped[str] = mapped_column(
        String(32), ForeignKey("rh_year_groups.code", ondelete="CASCADE"), nullable=False
    )
    subject_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("rh_subjects.id", ondelete="CASCADE"), nullable=False
    )
    unit_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("rh_units.id", ondelete="CASCADE")
    )
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )

    __table_args__ = (
        # PostgreSQL 15+: NULL unit_id counts as a value, so the subject-level edge is unique too.
        UniqueConstraint(
            "key_stage_code",
            "year_group_code",
            "subject_id",
            "unit_id",
            name="ux_rh_availability_edge",
            postgresql_nulls_not_distinct=True,
        ),
        Index("ix_rh_availability_lookup", "key_stage_code", "year_group_code", "subject_id"),
    )


class RhSyncRun(Base):
    """One execution of a sync job; the newest ``ok`` row is what health reports."""

    __tablename__ = "rh_sync_runs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    job: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="running")
    trigger: Mapped[str] = mapped_column(String(16), nullable=False, default="schedule")
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    counts: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    error: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (Index("ix_rh_sync_runs_job_started", "job", "started_at"),)


class RhResource(Base):
    """A resource the hub publishes — a worksheet, a lesson slide deck, a video (#399).

    The curriculum tables hold the tree; this holds what is actually taught against it. The hub
    returns the topic and unit as **titles**, not ids, so the links back to `rh_topics` and
    `rh_units` are resolved by name at sync time and may be null where no row matches.
    """

    __tablename__ = "rh_resources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    title: Mapped[str] = mapped_column(String(1000), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    key_stage_code: Mapped[str | None] = mapped_column(String(32), index=True)
    year_group_code: Mapped[str | None] = mapped_column(String(64), index=True)
    subject_name: Mapped[str | None] = mapped_column(String(200))
    unit_title: Mapped[str | None] = mapped_column(String(500))
    topic_title: Mapped[str | None] = mapped_column(String(500))
    #: Resolved from the titles above where the mirror has a matching row.
    topic_id: Mapped[int | None] = mapped_column(Integer, index=True)
    unit_id: Mapped[int | None] = mapped_column(Integer, index=True)
    file_url: Mapped[str | None] = mapped_column(Text)
    youtube_url: Mapped[str | None] = mapped_column(Text)
    external_url: Mapped[str | None] = mapped_column(Text)
    raw: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )

    __table_args__ = (
        Index("ix_rh_resources_placement", "key_stage_code", "year_group_code", "subject_name"),
    )


class RhDocument(Base):
    """The file behind a resource, once its text has been read (#399).

    One row per resource we could fetch and extract. `status` records why a resource has no
    text — a deck we cannot open, a download that failed — so a failed extraction is not
    retried on every sync for ever, and `extractor_version` records which readers said so, so
    that judgement is revisited when the readers change rather than standing for ever.
    """

    __tablename__ = "rh_documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    resource_id: Mapped[int] = mapped_column(
        ForeignKey("rh_resources.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    content_type: Mapped[str | None] = mapped_column(String(128))
    #: `indexed`, `unsupported` (a format we cannot read) or `failed` (the fetch or parse broke).
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="indexed", index=True)
    detail: Mapped[str | None] = mapped_column(Text)
    characters: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    #: `app.hub.extract.EXTRACTOR_VERSION` at the time this row was written. A row from an older
    #: version is re-read on the next sync, which is what lets a new reader pick up the files a
    #: previous build could only write off as unsupported.
    extractor_version: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )


class RhDocumentChunk(Base):
    """A readable slice of a document, which is what generation is actually given (#399).

    Chunks carry their resource's placement so retrieval is a plain indexed lookup on the topic
    the teacher chose — no embedding, because we are not searching. The topic is already known;
    semantic search would only add a way to be wrong about it.
    """

    __tablename__ = "rh_document_chunks"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rh_documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    resource_id: Mapped[int] = mapped_column(
        ForeignKey("rh_resources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ordinal: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    topic_id: Mapped[int | None] = mapped_column(Integer, index=True)
    unit_id: Mapped[int | None] = mapped_column(Integer, index=True)

    __table_args__ = (Index("ix_rh_chunks_topic_ordinal", "topic_id", "ordinal"),)


__all__ = [
    "RhAvailability",
    "RhDocument",
    "RhDocumentChunk",
    "RhKeyStage",
    "RhResource",
    "RhSubject",
    "RhSyncRun",
    "RhTopic",
    "RhUnit",
    "RhYearGroup",
]
