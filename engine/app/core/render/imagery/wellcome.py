"""Wellcome Collection: the human body, medicine and science history (#402).

The anatomy a curriculum teaches — the skeleton, the heart, teeth, the digestive system — is
drawn better in Wellcome's catalogue than anywhere else openly licensed, because it is built
from centuries of medical illustration and most of it is public domain. For "a human femur" or
"a diagram of the human skeleton" this is the strongest source we have.

Pictures are served over IIIF, so the catalogue gives an ``info.json`` and the image itself is
whatever size we ask for: 480px wide, which is a worksheet thumbnail and not a 200MB scan.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, read_licence
from app.core.render.imagery.fetch import fetch_json, items

API = "https://api.wellcomecollection.org/catalogue/v2/works"
#: Wellcome's licence ids for the four we may print.
LICENCES = "cc0,pdm,cc-by,cc-by-sa"
THUMB_WIDTH = 480


class WellcomeSource:
    name = "wellcome"

    def __init__(self, client: httpx.AsyncClient) -> None:
        self._http = client

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        body = await fetch_json(
            self._http,
            API,
            params={
                "query": subject,
                "include": "items",
                "items.locations.license": LICENCES,
                "items.locations.locationType": "iiif-image",  # only works with a picture
                "pageSize": str(max(1, min(limit, 20))),
            },
            source=self.name,
        )
        out: list[Candidate] = []
        for work in items(body, "results"):
            if isinstance(work, dict) and (candidate := _candidate(work)) is not None:
                out.append(candidate)
        return out[:limit]


def _candidate(work: dict[str, Any]) -> Candidate | None:
    title = str(work.get("title") or "")
    for item in work.get("items") or []:
        if not isinstance(item, dict):
            continue
        for location in item.get("locations") or []:
            if not isinstance(location, dict):
                continue
            url = location.get("url")
            if not isinstance(url, str) or "/image/" not in url:
                continue
            raw = location.get("license")
            licence_id = licence_url = ""
            if isinstance(raw, dict):
                licence_id = str(raw.get("id") or raw.get("label") or "")
                licence_url = str(raw.get("url") or "")
            licence = read_licence(licence_id, attribution="Wellcome Collection", url=licence_url)
            if not licence.usable:
                continue
            return Candidate(
                url=_iiif(url),
                source=WellcomeSource.name,
                title=title,
                licence=licence,
                # IIIF keeps the aspect ratio, so only the width is known before fetching.
                width=THUMB_WIDTH,
                height=0,
                mime="image/jpeg",
                page_url=f"https://wellcomecollection.org/works/{work.get('id')}",
            )
    return None


def _iiif(info_url: str) -> str:
    """``.../image/M0006950/info.json`` to the 480px JPEG of the same picture."""
    base = info_url.removesuffix("/info.json").rstrip("/")
    return f"{base}/full/{THUMB_WIDTH},/0/default.jpg"


__all__ = ["API", "LICENCES", "THUMB_WIDTH", "WellcomeSource"]
