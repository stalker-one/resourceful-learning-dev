"""What every image source returns, and how candidates are compared (#402)."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Protocol

#: Licences we are willing to print in a worksheet a school hands to children, best first.
#: Public domain and CC0 need no attribution; the CC-BY family needs a credit line, which the
#: renderer prints. Anything not on this list is not used, however good the picture is.
#: ``stock`` is the Pixabay/Pexels style licence: free to use commercially and to modify, no
#: attribution required, but the picture may not be resold as a stock photo in its own right.
#: Printing one inside a worksheet is squarely within it. Ranked below the CC family because a
#: licence we can point at a deed for is worth more than one stated only in a site's terms.
LICENCE_RANK: dict[str, int] = {
    "pd": 100,
    "cc0": 100,
    "by": 80,
    "by-sa": 70,
    "stock": 60,
}
#: Matches the licence slugs the open libraries actually return, e.g. "cc-by-sa-4.0",
#: "CC BY 4.0", "public domain", "PDM 1.0".
_CC0 = re.compile(r"\bcc0\b", re.IGNORECASE)
_PD = re.compile(r"\b(public[\s-]?domain|pdm)\b", re.IGNORECASE)
_BY_SA = re.compile(r"\bby[\s-]sa\b", re.IGNORECASE)
_BY = re.compile(r"\bby\b", re.IGNORECASE)
#: Non-commercial and no-derivatives, refused before anything else is considered. "CC BY-NC"
#: contains "BY" as a whole word, so a plain BY test reads it as permissive and we would print
#: a non-commercial photograph on a sheet sold by subscription. Checked first, not last.
_FORBIDDEN = re.compile(r"\b(nc|nd|noncommercial|non[\s-]commercial|noderiv\w*)\b", re.IGNORECASE)


@dataclass(frozen=True, slots=True)
class Licence:
    """What we are allowed to do with a picture, and who must be credited."""

    code: str
    name: str = ""
    url: str = ""
    attribution: str = ""

    @property
    def rank(self) -> int:
        return LICENCE_RANK.get(self.code, 0)

    @property
    def usable(self) -> bool:
        return self.rank > 0

    @property
    def needs_credit(self) -> bool:
        return self.code in ("by", "by-sa")


#: A licence that is permissive by the publisher's own terms rather than by a CC deed.
def stock_licence(name: str, *, attribution: str = "", url: str = "") -> Licence:
    return Licence(code="stock", name=name, url=url, attribution=attribution)


def read_licence(raw: str | None, *, attribution: str = "", url: str = "") -> Licence:
    """Map whatever a library calls its licence onto the four we accept."""
    text = (raw or "").strip()
    if not text or _FORBIDDEN.search(text):
        return Licence(code="", name=text, url=url, attribution=attribution)
    if _CC0.search(text):
        return Licence(code="cc0", name=text, url=url, attribution=attribution)
    if _PD.search(text):
        return Licence(code="pd", name=text, url=url, attribution=attribution)
    if _BY_SA.search(text):
        return Licence(code="by-sa", name=text, url=url, attribution=attribution)
    if _BY.search(text):
        return Licence(code="by", name=text, url=url, attribution=attribution)
    return Licence(code="", name=text, url=url, attribution=attribution)


@dataclass(frozen=True, slots=True)
class Candidate:
    """One picture a source is offering, before we decide whether to use it."""

    url: str
    source: str
    title: str = ""
    licence: Licence = field(default_factory=lambda: Licence(code="pd"))
    width: int = 0
    height: int = 0
    mime: str = ""
    page_url: str = ""

    @property
    def is_vector(self) -> bool:
        return self.mime.endswith("svg+xml") or self.url.lower().endswith(".svg")


class ImageSource(Protocol):
    """A place to look for a picture of something."""

    name: str

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        """Candidates for `subject`, best effort — never raises, returns [] when it cannot."""
        ...


__all__ = [
    "LICENCE_RANK",
    "Candidate",
    "ImageSource",
    "Licence",
    "read_licence",
    "stock_licence",
]
