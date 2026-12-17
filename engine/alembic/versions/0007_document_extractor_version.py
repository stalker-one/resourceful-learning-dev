"""Which reader version read a document, so adding a reader re-indexes (#399).

The resource index skips a document it has already settled, which is what keeps a nightly sync
from re-downloading two and a half thousand files. But "settled" included ``unsupported``, and
``unsupported`` is a statement about the readers we had at the time, not about the file: when
the Office readers landed, the PowerPoint and Word documents a PDF-only build had written off
stayed written off for ever.

Stamping each document with the reader version that produced it makes that self-correcting. The
default is 0 and the current version is 1, so every row already in the table is re-read once,
and after that only a reader change costs a re-read.

Revision ID: 0007
Revises: 0006
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: None = None
depends_on: None = None


def upgrade() -> None:
    op.add_column(
        "rh_documents",
        sa.Column("extractor_version", sa.SmallInteger(), nullable=False, server_default="0"),
    )
    op.create_index("ix_rh_documents_extractor_version", "rh_documents", ["extractor_version"])


def downgrade() -> None:
    op.drop_index("ix_rh_documents_extractor_version", table_name="rh_documents")
    op.drop_column("rh_documents", "extractor_version")
