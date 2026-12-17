"""Mirroring what the hub publishes, and reading the text out of it (#399).

The curriculum sync mirrors the *tree*: key stages, subjects, units, topics — names and ids and
nothing else. A worksheet generated from that is written from six strings and the model's own
recall, which is why its questions drift from what a class has actually been taught.

This mirrors what is taught against that tree. For every published resource it stores the
record, downloads the file behind it where there is one, reads the text out and slices it into
chunks. Generation then reads chunks for the topic the teacher chose.

No embeddings, deliberately. Retrieval here is not a search: the topic is already known, so a
chunk is found by an indexed lookup on `topic_id`. A vector index would only add a way to
return the wrong topic's material.

Extraction is best-effort by design. A deck we cannot open, a download that times out, a
scanned PDF with no text layer — each is recorded on the document row with a status so it is
not retried for ever, and the sheet is still written, just without that resource's text.
"""

from __future__ import annotations

import asyncio
import logging
import re
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import httpx
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import Database
from app.hub.client import HubClient
from app.hub.extract import (
    EXTRACTOR_VERSION,
    UnsupportedDocument,
    extract_text,
    format_of,
)
from app.hub.models import RhDocument, RhDocumentChunk, RhResource, RhTopic, RhUnit

log = logging.getLogger(__name__)

#: Characters per chunk, and the overlap between neighbours. A worksheet question and its
#: answer are usually within a few hundred characters of each other, so the window is small and
#: the overlap keeps a question from being split from what it needs.
CHUNK_CHARS = 1_200
CHUNK_OVERLAP = 150
#: Past this a document is a textbook, not a worksheet; the rest adds cost, not grounding.
MAX_DOCUMENT_CHARS = 60_000
#: How much of a file we are willing to pull for one resource. A published worksheet or deck is
#: comfortably inside this; anything larger is a video or a scan, and neither has text to read.
MAX_DOWNLOAD_BYTES = 12 * 1024 * 1024
#: How long one file may be parsed before the batch gives up on it and records why.
PARSE_TIMEOUT_SECONDS = 60.0

#: Resources downloaded at once, and the size of a commit. The hub is shared with the marketing
#: site, so this is as much politeness as throughput: 2,564 resources read one at a time is over
#: an hour of a daily job, and all of them held in memory before a commit is a gigabyte.
DOWNLOAD_BATCH = 16
# Zero-width joiners, the byte-order mark and non-breaking spaces come out of Word and
# PowerPoint exports in quantity. They are invisible, they do not separate words, and every one
# of them costs a token in the prompt. Written as code points because a literal would be
# invisible in this file too.
_ZERO_WIDTH = (0x200B, 0x200C, 0x200D, 0x2060, 0xFEFF)
_INVISIBLE = re.compile("[" + "".join(map(chr, _ZERO_WIDTH)) + "]")
#: Space, tab, CR, form feed, vertical tab and the non-breaking space.
_BLANKS = (0x20, 0x09, 0x0D, 0x0C, 0x0B, 0xA0)
_WHITESPACE = re.compile("[" + "".join(map(chr, _BLANKS)) + "]+")
_BLANK_LINES = re.compile(r"\n{3,}")


@dataclass(slots=True)
class ResourceSyncResult:
    resources: int = 0
    documents: int = 0
    chunks: int = 0
    unsupported: int = 0
    failed: int = 0

    def as_counts(self) -> dict[str, int]:
        return {
            "resources": self.resources,
            "documents": self.documents,
            "chunks": self.chunks,
            "unsupported": self.unsupported,
            "failed": self.failed,
        }


def _tidy(text: str) -> str:
    """Printable text with its layout noise taken out, so a chunk is mostly words."""
    cleaned = _WHITESPACE.sub(" ", _INVISIBLE.sub("", text).replace("\x00", " "))
    cleaned = "\n".join(line.strip() for line in cleaned.splitlines())
    return _BLANK_LINES.sub("\n\n", cleaned).strip()


def chunk(text: str, *, size: int = CHUNK_CHARS, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Slice text into overlapping windows, breaking at the cleanest boundary in each.

    Breaking mid-sentence costs the model the end of one idea and the start of the next, so the
    window is nudged back to the last boundary in its second half: a blank line first, which in
    a deck is a slide break, then a single newline, which is a paragraph or a table row. Word
    documents have no blank lines at all — every window would split mid-sentence without the
    second choice.

    Both ends are placed, not just the end. Taking the overlap off the end of one window lands
    the next one mid-sentence however carefully the break was chosen, so the resume point is
    nudged *forward* to the next line start. The overlap is therefore "a line or so back", not
    exactly `overlap` characters — which is what it was for: keeping a question with its answer.
    """
    body = _tidy(text)[:MAX_DOCUMENT_CHARS]
    if not body:
        return []
    out: list[str] = []
    start = 0
    while start < len(body):
        end = min(len(body), start + size)
        if end < len(body):
            floor = start + size // 2
            for boundary in ("\n\n", "\n"):
                split = body.rfind(boundary, floor, end)
                if split > start:
                    end = split
                    break
        piece = body[start:end].strip()
        if len(piece) > 40:  # a line of page furniture is not a chunk
            out.append(piece)
        if end >= len(body):
            break
        resume = max(end - overlap, start + 1)
        # The first line start at or after the overlap point, and never past this window's own
        # end, so no text is skipped. ``resume + 1`` always beats ``start``, so this terminates.
        line = body.find("\n", resume, end + 1)
        start = line + 1 if line != -1 else resume
    return out


class _TooLarge(Exception):
    """The file is bigger than we are willing to read for one resource."""


async def _download(client: httpx.AsyncClient, url: str) -> tuple[bytes, str | None]:
    """The bytes at `url`, streamed and abandoned as soon as they pass the cap.

    Streaming is the difference between reading a worksheet and reading whatever a teacher
    uploaded: a declared length is trusted when it is there, and the body is cut off the moment
    it passes the cap when it is not, rather than pulling a hundred megabytes into memory to
    throw away all but the first twelve.
    """
    async with client.stream("GET", url, follow_redirects=True) as response:
        response.raise_for_status()
        content_type = response.headers.get("content-type")
        declared = response.headers.get("content-length")
        if declared is not None and declared.isdigit() and int(declared) > MAX_DOWNLOAD_BYTES:
            raise _TooLarge(declared)
        parts: list[bytes] = []
        size = 0
        async for part in response.aiter_bytes():
            parts.append(part)
            size += len(part)
            if size > MAX_DOWNLOAD_BYTES:
                raise _TooLarge(str(size))
        return b"".join(parts), content_type


async def _read(client: httpx.AsyncClient, url: str) -> tuple[str, str | None, str]:
    """Fetch `url` and return (text, content_type, status).

    Never raises. A url in a format no reader handles, a download that times out, a deck that
    will not open — each comes back as a status on the document row, because one bad file in
    2,564 must not stop the other 2,563 being indexed.
    """
    if format_of(url) is None:
        return "", None, "unsupported"
    content_type: str | None = None
    try:
        blob, content_type = await _download(client, url)
    except _TooLarge:
        # Refused, not truncated. A worksheet is not 12MB, and the first 12MB of a bigger file
        # is a corrupt zip or PDF — handing that to a parser spends CPU to learn nothing.
        return "", content_type, "unsupported"
    except Exception as exc:
        return "", None, f"failed:{type(exc).__name__}"
    try:
        # Parsing is CPU-bound — a sixty-slide deck blocks the event loop for long enough to
        # stall the generation requests sharing it, so it goes to a worker thread. The timeout
        # is for the pathological file, scanned or malformed, that a parser grinds on for
        # minutes: the batch moves on and the row records why.
        text = await asyncio.wait_for(
            asyncio.to_thread(extract_text, blob, url), timeout=PARSE_TIMEOUT_SECONDS
        )
    except TimeoutError:
        return "", content_type, "failed:ParseTimeout"
    except UnsupportedDocument:
        return "", content_type, "unsupported"
    except Exception as exc:
        return "", content_type, f"failed:{type(exc).__name__}"
    return text, content_type, "indexed"


def _key(value: str | None) -> str:
    """A topic or unit title stripped of its numbering, for matching titles to mirror rows."""
    cleaned = re.sub(r"^\s*\d+[.)]?\s*", "", (value or "").strip().lower())
    cleaned = re.sub(r"^unit\s*\d+\s*[:.-]?\s*", "", cleaned)
    return re.sub(r"[^a-z0-9 ]+", " ", cleaned).strip()


class ResourceSync:
    """Mirrors the hub's resources and indexes the text behind them."""

    def __init__(self, client: HubClient, db: Database) -> None:
        self._client = client
        self._db = db

    async def run(self, *, with_text: bool = True) -> ResourceSyncResult:
        result = ResourceSyncResult()
        items = await self._client.list_resources()
        if not items:
            log.info("hub published no resources")
            return result

        async with self._db.session() as session:
            topics, units = await self._title_index(session)
            stored = await self._store(session, items, topics, units, result)
            await session.commit()

        if with_text and stored:
            await self._index_text(stored, result)
        log.info("hub resource sync finished", extra={"counts": result.as_counts()})
        return result

    async def _title_index(self, session: AsyncSession) -> tuple[dict[str, int], dict[str, int]]:
        """Topic and unit titles to mirror ids — the hub names them, it does not id them."""
        topics = {
            _key(name): ident
            for ident, name in (await session.execute(select(RhTopic.id, RhTopic.name))).all()
        }
        units = {
            _key(name): ident
            for ident, name in (await session.execute(select(RhUnit.id, RhUnit.name))).all()
        }
        topics.pop("", None)
        units.pop("", None)
        return topics, units

    async def _store(
        self,
        session: AsyncSession,
        items: list[dict[str, Any]],
        topics: dict[str, int],
        units: dict[str, int],
        result: ResourceSyncResult,
    ) -> list[tuple[int, str, int | None, int | None]]:
        """Upsert every resource; return the ones with a file worth reading."""
        downloadable: list[tuple[int, str, int | None, int | None]] = []
        now = datetime.now(UTC)
        for item in items:
            ident = item.get("id")
            if not isinstance(ident, int):
                continue
            topic_id = topics.get(_key(item.get("topicTitle")))
            unit_id = units.get(_key(item.get("unitTitle")))
            values = {
                "id": ident,
                "title": str(item.get("title") or "Untitled")[:1000],
                "description": item.get("description"),
                "resource_type": str(item.get("resourceType") or "unknown").lower()[:64],
                "key_stage_code": item.get("keyStage"),
                "year_group_code": item.get("yearGroup"),
                "subject_name": item.get("subject"),
                "unit_title": item.get("unitTitle"),
                "topic_title": item.get("topicTitle"),
                "topic_id": topic_id,
                "unit_id": unit_id,
                "file_url": item.get("fileUrl"),
                "youtube_url": item.get("youtubeUrl"),
                "external_url": item.get("externalUrl"),
                "raw": item,
                "synced_at": now,
            }
            statement = insert(RhResource).values(**values)
            await session.execute(
                statement.on_conflict_do_update(
                    index_elements=[RhResource.id],
                    set_={k: v for k, v in values.items() if k != "id"},
                )
            )
            result.resources += 1
            file_url = item.get("fileUrl")
            if isinstance(file_url, str) and file_url.strip():
                downloadable.append((ident, file_url.strip(), topic_id, unit_id))
        return downloadable

    async def _index_text(
        self,
        downloadable: list[tuple[int, str, int | None, int | None]],
        result: ResourceSyncResult,
    ) -> None:
        """Download, extract and chunk in batches, failures recorded rather than raised.

        A batch is downloaded concurrently and written in one transaction. Serial downloads were
        fine for the hundred resources one page returns and are over an hour for all 2,564.
        """
        async with self._db.session() as session:
            done = await self._indexed_urls(session)
        pending = [row for row in downloadable if done.get(row[0]) != row[1]]
        if not pending:
            log.info("hub resources already indexed", extra={"resources": len(downloadable)})
            return

        async with httpx.AsyncClient(timeout=httpx.Timeout(45.0)) as http:
            for start in range(0, len(pending), DOWNLOAD_BATCH):
                batch = pending[start : start + DOWNLOAD_BATCH]
                reads = await asyncio.gather(*(_read(http, row[1]) for row in batch))
                async with self._db.session() as session:
                    for row, read in zip(batch, reads, strict=True):
                        resource_id, url, topic_id, unit_id = row
                        text, content_type, status = read
                        pieces = chunk(text) if status == "indexed" else []
                        if status == "indexed" and not pieces:
                            # The reader worked and the file has no text layer: a scanned PDF,
                            # or a deck that is entirely pictures. Recorded so it is not
                            # downloaded again every night for nothing.
                            status = "unsupported"
                        await self._write_document(
                            session,
                            resource_id,
                            url,
                            content_type,
                            status,
                            text,
                            pieces,
                            topic_id,
                            unit_id,
                        )
                        if status == "indexed":
                            result.documents += 1
                            result.chunks += len(pieces)
                        elif status == "unsupported":
                            result.unsupported += 1
                        else:
                            result.failed += 1
                    await session.commit()
                log.info(
                    "hub resource index progress",
                    extra={"read": min(start + DOWNLOAD_BATCH, len(pending)), "of": len(pending)},
                )

    async def _indexed_urls(self, session: AsyncSession) -> dict[int, str]:
        """Resource id to the url we last read it from, for everything already settled.

        One query rather than one per resource. A resource whose file has moved is absent from
        the map and is read again, and so is one settled by an older set of readers — a file is
        only `unsupported` relative to the readers that looked at it.
        """
        rows = (
            await session.execute(
                select(RhDocument.resource_id, RhDocument.source_url).where(
                    RhDocument.status.in_(("indexed", "unsupported")),
                    RhDocument.extractor_version == EXTRACTOR_VERSION,
                )
            )
        ).all()
        return {resource_id: url for resource_id, url in rows}

    async def _write_document(
        self,
        session: AsyncSession,
        resource_id: int,
        url: str,
        content_type: str | None,
        status: str,
        text: str,
        pieces: list[str],
        topic_id: int | None,
        unit_id: int | None,
    ) -> None:
        await session.execute(delete(RhDocument).where(RhDocument.resource_id == resource_id))
        document_id = uuid.uuid4()
        session.add(
            RhDocument(
                id=document_id,
                resource_id=resource_id,
                source_url=url,
                content_type=content_type,
                status=status.split(":")[0],
                detail=status if ":" in status else None,
                characters=len(text),
                extractor_version=EXTRACTOR_VERSION,
                fetched_at=datetime.now(UTC),
            )
        )
        for ordinal, piece in enumerate(pieces):
            session.add(
                RhDocumentChunk(
                    id=uuid.uuid4(),
                    document_id=document_id,
                    resource_id=resource_id,
                    ordinal=ordinal,
                    text=piece,
                    topic_id=topic_id,
                    unit_id=unit_id,
                )
            )


__all__ = ["CHUNK_CHARS", "ResourceSync", "ResourceSyncResult", "chunk"]
