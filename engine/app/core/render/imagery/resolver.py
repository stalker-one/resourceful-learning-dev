"""Choosing the picture for a question, and putting it on disk (#402).

Sources are asked in order of how well they fit a curriculum: the hub's own material first
where we have it, then Commons for diagrams, then Openverse for photographs, then generation.
Where several offer something, the best is chosen rather than the first: a labelled diagram
beats a holiday snapshot for "a series circuit", and a public-domain file beats one that must
be credited, all else equal.

What is *not* here matters as much. Anything whose answer depends on the picture — a shape to
count sides on, a clock to read, a rectangle to measure — is drawn, never fetched. A photograph
of "a hexagon" is a hexagon only if we are lucky, and a worksheet cannot be lucky.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import re
from dataclasses import asdict
from pathlib import Path

import httpx

from app.core.render.imagery.base import Candidate, ImageSource
from app.core.render.imagery.shrink import fit

log = logging.getLogger(__name__)

#: How much of a picture we will pull for one question.
MAX_BYTES = 4 * 1024 * 1024
#: A thumbnail on a worksheet. Anything narrower prints blurred.
MIN_EDGE = 120
#: Scoring weights. Relevance dominates: a perfectly licensed picture of the wrong thing is
#: worse than a well-licensed picture of the right one.
W_RELEVANCE = 10.0
W_LICENCE = 0.4
W_SOURCE = 3.0
W_SHAPE = 2.0
#: Below this share of the asked-for words, the picture is of something else and is refused.
MIN_RELEVANCE = 0.34
#: Candidates to carry forward from a round. Each one costs a download and, where the check is
#: on, a look at it; three is enough to get past a bad title without making a teacher wait.
MAX_TRIES = 3
#: How many forms of one subject to try before giving up on the libraries. "a British two pence
#: coin" finds nothing in a museum catalogue, "two pence coin" finds the coin, and "coin" finds
#: a coin — each step is a subset of the words asked for, so a match is still on topic.
MAX_QUERIES = 3
#: Consecutive empty answers before a source is left out for the rest of the process. A library
#: that is blocking us, rate-limiting us or simply unreachable otherwise costs the full timeout
#: on every picture of every sheet, which is how six pictures turn into a minute of waiting.
MISSES_BEFORE_SKIP = 5

_WORD = re.compile(r"[a-z0-9]+")
_STOP = frozenset(
    {"a", "an", "the", "of", "for", "and", "in", "on", "with", "to", "is", "are", "this"}
)


def terms(text: str) -> set[str]:
    """The words worth matching on, lowercased and stripped of filler."""
    return {w for w in _WORD.findall((text or "").lower()) if w not in _STOP and len(w) > 2}


def relevance(subject: str, candidate: Candidate) -> float:
    """How much of what we asked for appears in what we were offered, 0 to 1."""
    wanted = terms(subject)
    if not wanted:
        return 0.0
    got = terms(f"{candidate.title} {candidate.page_url}")
    return len(wanted & got) / len(wanted)


def variants(subject: str) -> list[str]:
    """The subject, then shorter forms of it, most specific first.

    English puts the head noun last, so dropping words from the front generalises without
    changing what is being asked for: "a British two pence coin" to "two pence coin" to "coin".
    Every variant is a subset of the original words, which is what lets relevance be scored
    against the variant actually used without opening the door to an unrelated picture.
    """
    text = (subject or "").strip()
    if not text:
        return []
    words = [w for w in _WORD.findall(text.lower()) if w not in _STOP]
    tails = [" ".join(words[start:]) for start in range(1, len(words))]
    tails = [t for t in tails if len(t) > 2]
    # The full phrase, one step broader, and the bare noun: the three that pay their way.
    picked = [text, *tails[:1], *tails[-1:]]
    out: list[str] = []
    for query in picked:
        if query and query not in out:
            out.append(query)
    return out[:MAX_QUERIES]


def shape_score(candidate: Candidate) -> float:
    """Prefers something that prints well small: big enough, and not a letterbox."""
    if candidate.width <= 0 or candidate.height <= 0:
        return 0.5  # unknown, so neither rewarded nor punished
    if min(candidate.width, candidate.height) < MIN_EDGE:
        return 0.0
    ratio = max(candidate.width, candidate.height) / min(candidate.width, candidate.height)
    if ratio <= 2.0:
        return 1.0
    return 0.4 if ratio <= 3.5 else 0.1


def score(subject: str, candidate: Candidate, source_rank: float) -> float:
    """One number per candidate, so "best" is a decision that can be read back later."""
    return (
        W_RELEVANCE * relevance(subject, candidate)
        + W_LICENCE * (candidate.licence.rank / 100.0)
        + W_SOURCE * source_rank
        + W_SHAPE * shape_score(candidate)
    )


class PictureResolver:
    """Finds, scores, downloads and caches the picture for one subject."""

    def __init__(
        self,
        media_dir: Path,
        sources: list[ImageSource],
        client: httpx.AsyncClient,
        *,
        generator: object | None = None,
        check: object | None = None,
    ) -> None:
        self._dir = Path(media_dir) / "pictures"
        self._sources = sources
        self._http = client
        self._generator = generator
        self._check = check
        #: Consecutive empty answers per source, for `MISSES_BEFORE_SKIP`.
        self._misses: dict[str, int] = {}

    def _slot(self, subject: str) -> Path:
        name = hashlib.sha256(subject.strip().lower().encode("utf-8")).hexdigest()[:32]
        return self._dir / name

    async def resolve(self, subject: str, context: str = "") -> Path | None:
        """The picture for `subject`, found or generated, cached after the first time."""
        subject = (subject or "").strip()
        if not subject:
            return None

        slot = self._slot(subject)
        cached = _cached(slot)
        if cached is not None:
            return cached

        # Best first, and each one is looked at before it is kept: scoring compares words,
        # and a title is not the picture. A candidate the model says is of something else
        # costs us the next candidate on the list, not the question's picture.
        for candidate in await self._shortlist(subject):
            blob = await self._download(candidate)
            if blob is None:
                continue
            if self._check is not None and not await self._check.shows(  # type: ignore[union-attr]
                blob, candidate.mime, subject
            ):
                continue
            stored = self._write(slot, candidate, blob)
            if stored is not None:
                return stored

        # Nothing suitable was published anywhere, so draw it rather than print a question
        # with a hole where its picture should be.
        if self._generator is not None:
            return await self._generator.ensure(subject, context)  # type: ignore[union-attr]
        return None

    async def _shortlist(self, subject: str) -> list[Candidate]:
        """The candidates worth looking at, best first, from the narrowest wording that has any."""
        for query in variants(subject):
            found = await self._round(query)
            if found:
                return found
        return []

    async def _round(self, query: str) -> list[Candidate]:
        """Ask every live source at once and rank what comes back, best first."""
        sources = [s for s in self._sources if self._misses.get(s.name, 0) < MISSES_BEFORE_SKIP]
        if not sources:
            return []
        found = await asyncio.gather(*(s.search(query) for s in sources), return_exceptions=True)
        ranked: list[tuple[float, Candidate]] = []
        for position, (source, result) in enumerate(zip(sources, found, strict=True)):
            if isinstance(result, BaseException) or not result:
                self._missed(source.name)
                continue
            self._misses[source.name] = 0
            # Earlier sources are listed because they suit a curriculum better, so their
            # candidates start ahead; a strong match further down still wins.
            source_rank = 1.0 - (position / max(1, len(sources)))
            for candidate in result:
                if not candidate.licence.usable:
                    continue
                ranked.append((score(query, candidate, source_rank), candidate))
        if not ranked:
            return []
        ranked.sort(key=lambda pair: pair[0], reverse=True)
        # A picture of the wrong thing is worse than no picture: the question still reads
        # without one, but a child looking at an unrelated photograph is misled.
        keep = [c for _, c in ranked if relevance(query, c) >= MIN_RELEVANCE][:MAX_TRIES]
        if not keep:
            log.info("no relevant picture", extra={"query": query, "best": round(ranked[0][0], 2)})
            return []
        log.info(
            "pictures shortlisted",
            extra={
                "query": query,
                "shortlist": [c.source for c in keep],
                "best": round(ranked[0][0], 2),
            },
        )
        return keep

    def _missed(self, name: str) -> None:
        self._misses[name] = self._misses.get(name, 0) + 1
        if self._misses[name] == MISSES_BEFORE_SKIP:
            log.warning(
                "image source set aside after repeated empty answers", extra={"source": name}
            )

    async def _download(self, candidate: Candidate) -> bytes | None:
        """The picture's bytes, or None where it could not be fetched or is too big."""
        try:
            async with self._http.stream("GET", candidate.url, follow_redirects=True) as r:
                r.raise_for_status()
                parts: list[bytes] = []
                size = 0
                async for chunk in r.aiter_bytes():
                    parts.append(chunk)
                    size += len(chunk)
                    if size > MAX_BYTES:
                        return None
                blob = b"".join(parts)
        except Exception as exc:  # try the next candidate, then the generator
            log.info("picture download failed", extra={"reason": type(exc).__name__})
            return None
        return blob or None

    def _write(self, slot: Path, candidate: Candidate, blob: bytes) -> Path | None:
        """Put the picture on disk, at printing size, and record what it is and who made it."""
        blob, suffix = fit(blob, is_vector=candidate.is_vector)
        path = slot.with_suffix(suffix)
        try:
            self._dir.mkdir(parents=True, exist_ok=True)
            scratch = path.with_suffix(path.suffix + ".part")
            scratch.write_bytes(blob)
            scratch.replace(path)
            # The credit line is printed on the sheet, so it is stored beside the picture
            # rather than left in a log nobody reads at print time.
            meta = asdict(candidate) | {"licence": asdict(candidate.licence)}
            slot.with_suffix(".json").write_text(json.dumps(meta), encoding="utf-8")
        except OSError as exc:
            log.warning("picture could not be stored", extra={"reason": type(exc).__name__})
            return None
        return path


def _cached(slot: Path) -> Path | None:
    for suffix in (".svg", ".img", ".png"):
        path = slot.with_suffix(suffix)
        if path.exists() and path.stat().st_size > 0:
            return path
    return None


__all__ = [
    "MAX_BYTES",
    "MAX_QUERIES",
    "MAX_TRIES",
    "MIN_EDGE",
    "MIN_RELEVANCE",
    "MISSES_BEFORE_SKIP",
    "PictureResolver",
    "relevance",
    "score",
    "shape_score",
    "terms",
    "variants",
]
