"""``worksheet_documents``: every generated worksheet, keyed by the id in the document."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Index, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class WorksheetRow(Base):
    __tablename__ = "worksheet_documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[str | None] = mapped_column(String(64))
    school_id: Mapped[str | None] = mapped_column(String(64))
    #: `None` when the sheet covers a whole unit (#1109); `unit_id` says which.
    topic_id: Mapped[int | None] = mapped_column(Integer)
    unit_id: Mapped[int | None] = mapped_column(Integer)
    tool_version: Mapped[str] = mapped_column(String(16), nullable=False)
    request: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    document: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    __table_args__ = (
        Index("ix_worksheet_documents_user_created", "user_id", "created_at"),
        # Leads with the unit, because a whole-unit sheet has no topic to look up by and a
        # topic sheet records both (#1109).
        Index("ix_worksheet_documents_unit_topic", "unit_id", "topic_id"),
    )


__all__ = ["WorksheetRow"]
