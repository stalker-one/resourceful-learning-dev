"""Pixabay and Pexels: the everyday objects the open archives do not hold (#402).

Commons has a labelled diagram of the human ear and Wellcome has a Renaissance drawing of a
femur, but neither has a clean photograph of a lunchbox, a bus, a pencil case, a child cleaning
their teeth, or a bowl of apples — and a KS1 sheet asks for those constantly. These two
libraries are full of them, and both licences allow commercial use and modification without
attribution, which is what printing one on a subscription worksheet needs.

Both want a free API key. Without one the source is simply not built, and the rest of the chain
carries on: these are the breadth at the end of the queue, not the foundation.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, stock_licence
from app.core.render.imagery.fetch import fetch_json, items

PIXABAY_API = "https://pixabay.com/api/"
PEXELS_API = "https://api.pexels.com/v1/search"


class PixabaySource:
    """Illustrations as well as photographs, which suits a primary sheet (#402)."""

    name = "pixabay"

    def __init__(self, client: httpx.AsyncClient, key: str) -> None:
        self._http = client
        self._key = key

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        body = await fetch_json(
            self._http,
            PIXABAY_API,
            params={
                "key": self._key,
                "q": subject,
                "image_type": "all",
                "safesearch": "true",  # these are printed for children
                # Pixabay rejects per_page below 3, and a sheet never needs more than a page.
                "per_page": str(max(3, min(limit, 20))),
            },
            source=self.name,
        )
        out: list[Candidate] = []
        for hit in items(body, "hits"):
            if isinstance(hit, dict) and (candidate := _pixabay(hit)) is not None:
                out.append(candidate)
        return out[:limit]


def _pixabay(hit: dict[str, Any]) -> Candidate | None:
    url = hit.get("webformatURL") or hit.get("previewURL")
    if not isinstance(url, str) or not url:
        return None
    return Candidate(
        url=url,
        source=PixabaySource.name,
        # Pixabay has no titles, only tags, and the tags are what the picture is of.
        title=str(hit.get("tags") or ""),
        licence=stock_licence(
            "Pixabay Content License",
            attribution=str(hit.get("user") or ""),
            url="https://pixabay.com/service/license-summary/",
        ),
        width=int(hit.get("webformatWidth") or hit.get("imageWidth") or 0),
        height=int(hit.get("webformatHeight") or hit.get("imageHeight") or 0),
        mime="image/jpeg",
        page_url=str(hit.get("pageURL") or ""),
    )


class PexelsSource:
    """Photographs, generally better lit and better composed than Pixabay's (#402)."""

    name = "pexels"

    def __init__(self, client: httpx.AsyncClient, key: str) -> None:
        self._http = client
        self._key = key

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        body = await fetch_json(
            self._http,
            PEXELS_API,
            params={"query": subject, "per_page": str(max(1, min(limit, 20)))},
            headers={"Authorization": self._key},
            source=self.name,
        )
        out: list[Candidate] = []
        for photo in items(body, "photos"):
            if isinstance(photo, dict) and (candidate := _pexels(photo)) is not None:
                out.append(candidate)
        return out[:limit]


def _pexels(photo: dict[str, Any]) -> Candidate | None:
    source = photo.get("src")
    source = source if isinstance(source, dict) else {}
    url = source.get("medium") or source.get("small") or source.get("original")
    if not isinstance(url, str) or not url:
        return None
    return Candidate(
        url=url,
        source=PexelsSource.name,
        # Pexels' alt text describes the photograph; the page URL carries a slug of it too.
        title=str(photo.get("alt") or ""),
        licence=stock_licence(
            "Pexels License",
            attribution=str(photo.get("photographer") or ""),
            url="https://www.pexels.com/license/",
        ),
        width=int(photo.get("width") or 0),
        height=int(photo.get("height") or 0),
        mime="image/jpeg",
        page_url=str(photo.get("url") or ""),
    )


__all__ = ["PEXELS_API", "PIXABAY_API", "PexelsSource", "PixabaySource"]
