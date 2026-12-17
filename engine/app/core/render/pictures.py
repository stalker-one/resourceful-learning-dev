"""Where a teacher's own pictures land on the sheet (#245).

A KS1 worksheet in the design is full of pictures, and only some of them belong to a question. The
rest are the teacher's: a mascot in the corner, something cheerful beside the hard one, a trophy at
the end. Those are uploaded against the template, and this module decides where each one goes.

Not literally at random. :func:`scatter` is seeded from the worksheet, so printing the same sheet
twice gives the same page — a teacher who checked a copy and then printed thirty should get thirty
of what they checked. Within that it spreads: at most one picture per block, so a sheet never ends
up lopsided, and never into a block whose template turned pictures off (#242).

A block here is one *placing*, not a kind (#263). Keying by kind put the same picture in every
panel that happened to classify the same way — pin one to Short Questions on a sheet with four
short-questions panels and it printed four times. The pin names the block it was given to.
"""

from __future__ import annotations

import hashlib
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Literal

#: What a picture is for. The role decides where it may go, not how it looks.
PictureRole = Literal["decoration", "mascot", "counter"]

#: Where it sits inside its block.
PictureAlign = Literal["auto", "left", "right", "centre"]


@dataclass(frozen=True, slots=True)
class Placed:
    """One picture, and where it ended up."""

    url: str
    alt: str
    role: PictureRole
    align: PictureAlign


def _field(item: Any, name: str) -> Any:
    """Read a field whether it arrives as a model or as plain JSON."""
    if isinstance(item, dict):
        return item.get(name)
    return getattr(item, name, None)


def _role_of(image: Any) -> PictureRole:
    """The role, narrowed. A value we do not know is decoration — the harmless one."""
    named = str(_field(image, "role") or "decoration")
    return named if named in ("decoration", "mascot", "counter") else "decoration"  # type: ignore[return-value]


def _align_of(image: Any) -> PictureAlign:
    named = str(_field(image, "align") or "auto")
    return named if named in ("auto", "left", "right", "centre") else "auto"  # type: ignore[return-value]


def _rank(seed: str, url: str) -> int:
    """A stable number for this picture on this sheet.

    Hashing rather than `random.shuffle` because the order has to survive a process restart, a
    different Python version and a re-render months later: the cached PDF and a fresh one must
    agree, or a reprint quietly becomes a different worksheet.
    """
    digest = hashlib.sha1(f"{seed}:{url}".encode(), usedforsecurity=False)
    return int.from_bytes(digest.digest()[:8], "big")


def mascot_of(images: Sequence[Any] | None) -> Placed | None:
    """The one picture that belongs in the header corner, if the teacher set one."""
    for image in images or ():
        if _field(image, "role") == "mascot" and _field(image, "url"):
            return Placed(
                url=str(_field(image, "url")),
                alt=str(_field(image, "alt") or ""),
                role="mascot",
                align="right",
            )
    return None


def _pin(image: Any, blocks: Sequence[dict[str, Any]], free: Sequence[str]) -> str | None:
    """The block this picture was given to, if it is still free.

    By id, which is one panel. A template written before blocks could repeat pinned by kind
    instead, and that still means the first panel of that kind rather than all of them (#263).
    """
    wanted = _field(image, "block_id") or _field(image, "blockId")
    if wanted and str(wanted) in free:
        return str(wanted)
    kind = _field(image, "block_kind") or _field(image, "blockKind")
    if kind:
        for block in blocks:
            if str(block.get("kind")) == str(kind) and str(block.get("id")) in free:
                return str(block.get("id"))
    return None


def scatter(
    images: Sequence[Any] | None,
    blocks: Sequence[dict[str, Any]],
    *,
    seed: str = "",
) -> dict[str, Placed]:
    """Spread the teacher's pictures across the sheet's blocks, one each at most.

    Returns the id of the block each picture landed on. A picture pinned to one goes there and
    takes the place; the rest fill what is left, in a seeded order so the sheet reprints the
    same. Blocks that said no to pictures are skipped, and leftovers are simply not placed —
    squeezing two into one block, or spilling onto a second page, would both be worse than a
    picture that did not appear.
    """
    if not images or not blocks:
        return {}

    # A block only takes a picture if its template did not switch them off (#242).
    open_ids = [
        str(block.get("id"))
        for block in blocks
        if block.get("images") is not False and block.get("id")
    ]
    if not open_ids:
        return {}

    placed: dict[str, Placed] = {}
    free = list(open_ids)
    floating: list[Any] = []

    for image in images:
        url = _field(image, "url")
        role = _role_of(image)
        if not url or role == "mascot":
            continue
        pinned = _pin(image, blocks, free)
        if pinned:
            free.remove(pinned)
            placed[pinned] = Placed(
                url=str(url),
                alt=str(_field(image, "alt") or ""),
                role=role,
                align=_align_of(image),
            )
        else:
            floating.append(image)

    # Seeded, so the same worksheet always puts the same picture in the same place.
    floating.sort(key=lambda image: _rank(seed, str(_field(image, "url"))))
    for image, block_id in zip(floating, free, strict=False):
        placed[block_id] = Placed(
            url=str(_field(image, "url")),
            alt=str(_field(image, "alt") or ""),
            role=_role_of(image),
            align=_align_of(image),
        )
    return placed


__all__ = ["PictureAlign", "PictureRole", "Placed", "mascot_of", "scatter"]
