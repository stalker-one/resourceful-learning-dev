"""Smithsonian Open Access: specimens, fossils and machines, photographed properly (#402).

Where this earns its place is the topics the other sources are thin on — evolution and
inheritance above all. A fossil, a trilobite, a Galapagos finch, a mammoth tooth, an early
steam engine: these are museum objects, and the Smithsonian has photographed several million
of them and released them as CC0.

Only the CC0 records are used. The catalogue also holds items whose rights are reserved, and
they are marked, so the filter is on what the record itself says rather than on a guess.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, Licence
from app.core.render.imagery.fetch import fetch_json, items

API = "https://api.si.edu/openaccess/api/v1.0/search"
#: What the record must say before we print the picture.
OPEN_ACCESS = "CC0"
LICENCE = Licence(
    code="cc0",
    name="CC0 (Smithsonian Open Access)",
    url="https://creativecommons.org/publicdomain/zero/1.0/",
)


class SmithsonianSource:
    name = "smithsonian"

    def __init__(self, client: httpx.AsyncClient, key: str) -> None:
        self._http = client
        self._key = key

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        body = await fetch_json(
            self._http,
            API,
            params={
                "api_key": self._key,
                # Only records that actually carry an image, and only the open ones.
                "q": f'{subject} AND online_media_type:"Images" AND media_usage:"CC0"',
                "rows": str(max(1, min(limit, 20))),
            },
            source=self.name,
        )
        out: list[Candidate] = []
        for row in items(body, "response", "rows"):
            if isinstance(row, dict) and (candidate := _candidate(row)) is not None:
                out.append(candidate)
        return out[:limit]


def _candidate(row: dict[str, Any]) -> Candidate | None:
    content = row.get("content")
    content = content if isinstance(content, dict) else {}
    descriptive = content.get("descriptiveNonRepeating")
    descriptive = descriptive if isinstance(descriptive, dict) else {}
    online = descriptive.get("online_media")
    online = online if isinstance(online, dict) else {}
    for media in online.get("media") or []:
        if not isinstance(media, dict):
            continue
        usage = media.get("usage")
        access = str(usage.get("access") if isinstance(usage, dict) else "")
        if access != OPEN_ACCESS:
            continue
        url = media.get("thumbnail") or media.get("content")
        if not isinstance(url, str) or not url:
            continue
        return Candidate(
            url=url,
            source=SmithsonianSource.name,
            title=str(row.get("title") or ""),
            licence=LICENCE,
            width=0,  # the catalogue does not state the thumbnail's size
            height=0,
            mime="image/jpeg",
            page_url=str(media.get("guid") or descriptive.get("record_link") or ""),
        )
    return None


__all__ = ["API", "LICENCE", "OPEN_ACCESS", "SmithsonianSource"]
