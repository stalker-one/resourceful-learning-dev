"""NASA's image library: space, Earth and the physical sciences (#402).

Narrow but unbeatable where it applies. The planets, the Moon's phases, the seasons, a rocket,
a hurricane from orbit, the Sun — KS2 Earth and Space asks for exactly these, and NASA's own
photographs of them are public domain, so there is nothing to credit and nothing to check.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, Licence
from app.core.render.imagery.fetch import fetch_json, items

API = "https://images-api.nasa.gov/search"
#: NASA media is generally not copyrighted.
LICENCE = Licence(
    code="pd",
    name="NASA public domain",
    url="https://www.nasa.gov/nasa-brand-center/images-and-media/",
)


class NasaSource:
    name = "nasa"

    def __init__(self, client: httpx.AsyncClient) -> None:
        self._http = client

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        body = await fetch_json(
            self._http,
            API,
            params={
                "q": subject,
                "media_type": "image",
                "page_size": str(max(1, min(limit, 20))),
            },
            source=self.name,
        )
        out: list[Candidate] = []
        for item in items(body, "collection", "items"):
            if isinstance(item, dict) and (candidate := _candidate(item)) is not None:
                out.append(candidate)
        return out[:limit]


def _candidate(item: dict[str, Any]) -> Candidate | None:
    data = (item.get("data") or [{}])[0]
    if not isinstance(data, dict):
        return None
    url = ""
    width = height = 0
    for link in item.get("links") or []:
        if isinstance(link, dict) and link.get("render") == "image" and link.get("href"):
            url = str(link["href"])
            width, height = int(link.get("width") or 0), int(link.get("height") or 0)
            break
    if not url:
        return None
    identifier = data.get("nasa_id")
    return Candidate(
        url=url,
        source=NasaSource.name,
        title=str(data.get("title") or ""),
        licence=LICENCE,
        width=width,
        height=height,
        mime="image/jpeg",
        page_url=f"https://images.nasa.gov/details/{identifier}" if identifier else "",
    )


__all__ = ["API", "LICENCE", "NasaSource"]
