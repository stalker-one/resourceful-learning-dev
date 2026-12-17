"""iNaturalist: photographs of living things, taken by people who identified them (#402).

Half of a primary science curriculum is organisms — a Venus flytrap, an oak leaf, a woodlouse,
a barn owl — and this is the largest openly licensed collection of them there is, with the name
of the species attached by the naturalists who confirmed it. That identification is the reason
to use it: a photograph filed under *Dionaea muscipula* is a Venus flytrap, not a photograph
captioned "my new plant!".

Only observations whose photos carry CC0, CC-BY or CC-BY-SA are asked for. The site's default
licence is CC-BY-NC, which these sheets may not use, so the filter is applied at the API rather
than afterwards — otherwise almost every result would be a discard.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, read_licence
from app.core.render.imagery.fetch import fetch_json, items

API = "https://api.inaturalist.org/v1/observations"
#: The licences a school worksheet may carry, in iNaturalist's spelling.
LICENCES = "cc0,cc-by,cc-by-sa"


class INaturalistSource:
    name = "inaturalist"

    def __init__(self, client: httpx.AsyncClient) -> None:
        self._http = client

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        body = await fetch_json(
            self._http,
            API,
            params={
                "q": subject,
                "photo_license": LICENCES,
                "per_page": str(max(1, min(limit, 20))),
                "order_by": "votes",  # the community's own pick of the best photograph
                "quality_grade": "research",  # the identification has been confirmed
                "photos": "true",
            },
            source=self.name,
        )
        out: list[Candidate] = []
        for observation in items(body, "results"):
            if not isinstance(observation, dict):
                continue
            taxon = observation.get("taxon")
            taxon = taxon if isinstance(taxon, dict) else {}
            # "Venus flytrap Dionaea muscipula" — the common name is what a subject says, the
            # scientific name is what the rest of the record is filed under.
            name = " ".join(
                str(taxon.get(key) or "") for key in ("preferred_common_name", "name")
            ).strip()
            for photo in observation.get("photos") or []:
                if (candidate := _candidate(photo, name)) is not None:
                    out.append(candidate)
                    break  # one photograph per observation; the rest are the same plant
        return out[:limit]


def _candidate(photo: Any, name: str) -> Candidate | None:
    if not isinstance(photo, dict):
        return None
    url = photo.get("url")
    if not isinstance(url, str) or not url:
        return None
    # The listed URL is the 75px square thumbnail; the same path at "medium" is around 500px,
    # which is what a worksheet wants. Nothing else about the URL changes.
    url = url.replace("/square.", "/medium.")
    licence = read_licence(
        str(photo.get("license_code") or ""), attribution=str(photo.get("attribution") or "")
    )
    if not licence.usable:
        return None
    size = photo.get("original_dimensions")
    width = height = 0
    if isinstance(size, dict):
        width, height = int(size.get("width") or 0), int(size.get("height") or 0)
    identifier = photo.get("id")
    return Candidate(
        url=url,
        source=INaturalistSource.name,
        title=name,
        licence=licence,
        width=width,
        height=height,
        mime="image/jpeg",
        page_url=f"https://www.inaturalist.org/photos/{identifier}" if identifier else "",
    )


__all__ = ["API", "LICENCES", "INaturalistSource"]
