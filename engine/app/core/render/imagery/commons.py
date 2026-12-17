"""Wikimedia Commons: the best single source for curriculum pictures (#402).

Commons is where the diagrams a science curriculum actually needs already live — a labelled
human skeleton, a series circuit, the parts of a flower, a bar magnet's field lines, every
British coin — and almost all of it is public domain or CC-BY. No API key, no quota to manage,
and the licence is stated per file rather than guessed from a page.

Searched through the generator API in one request: `generator=search` finds the files and
`prop=imageinfo` returns each one's URL, size, mime type and licence together, so there is no
second round trip per result.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, read_licence
from app.core.render.imagery.fetch import fetch_json, items

API = "https://commons.wikimedia.org/w/api.php"
#: Wide enough to print crisply at thumbnail size, small enough not to pull a 40MB scan.
THUMB_WIDTH = 480


class CommonsSource:
    name = "wikimedia-commons"

    def __init__(self, client: httpx.AsyncClient) -> None:
        self._http = client

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        body = await fetch_json(
            self._http,
            API,
            params={
                "action": "query",
                "format": "json",
                "formatversion": "2",
                "generator": "search",
                # No `filetype:` clause. `filetype:bitmap|drawing` is not CirrusSearch syntax —
                # it is read as part of the phrase and matches nothing, so every search came
                # back empty on the rare occasions it was not already refused. What it was for
                # is done below instead, by discarding anything whose mime type is not an image.
                "gsrsearch": subject,
                "gsrnamespace": "6",  # File:
                "gsrlimit": str(max(1, min(limit, 20))),
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": str(THUMB_WIDTH),
            },
            source=self.name,
        )
        out: list[Candidate] = []
        for page in items(body, "query", "pages"):
            if isinstance(page, dict) and (candidate := _candidate(page)) is not None:
                out.append(candidate)
        return out


def _candidate(page: dict[str, Any]) -> Candidate | None:
    info = (page.get("imageinfo") or [{}])[0]
    if not isinstance(info, dict):
        return None
    # The scaled thumbnail where Commons made one, the original otherwise. Never the original
    # of a 40MB museum scan when a 480px copy is on offer.
    url = info.get("thumburl") or info.get("url")
    if not isinstance(url, str) or not url:
        return None
    mime = str(info.get("mime") or "")
    # Commons files include PDFs, audio and video; only a picture can go on a worksheet.
    if mime and not mime.startswith("image/"):
        return None
    meta = info.get("extmetadata") or {}
    licence = read_licence(
        _meta(meta, "LicenseShortName") or _meta(meta, "License"),
        attribution=_meta(meta, "Artist") or _meta(meta, "Credit"),
        url=_meta(meta, "LicenseUrl"),
    )
    if not licence.usable:
        return None
    return Candidate(
        url=url,
        source=CommonsSource.name,
        title=str(page.get("title") or "").removeprefix("File:"),
        licence=licence,
        width=int(info.get("thumbwidth") or info.get("width") or 0),
        height=int(info.get("thumbheight") or info.get("height") or 0),
        mime=mime,
        page_url=str(info.get("descriptionurl") or ""),
    )


def _meta(meta: dict[str, Any], key: str) -> str:
    """One extmetadata value, with the HTML Commons wraps credits in taken out."""
    import re

    entry = meta.get(key)
    value = entry.get("value") if isinstance(entry, dict) else entry
    if not isinstance(value, str):
        return ""
    return re.sub(r"<[^>]+>", " ", value).strip()


__all__ = ["API", "THUMB_WIDTH", "CommonsSource"]
