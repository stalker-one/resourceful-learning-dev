"""Openverse: one search across Flickr, museums and the rest of the CC web (#402).

Commons is strongest on diagrams; Openverse reaches the photographs — a real sundew, a child's
hand holding coins, a horseshoe magnet on a desk. It aggregates many providers behind one
licence-filtered API, so a single query covers sources we would otherwise integrate one by one.

Asked only for licences we can print, so a result that comes back is already usable.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, read_licence
from app.core.render.imagery.fetch import fetch_json, items

API = "https://api.openverse.org/v1/images/"
#: Only the licences a printed school worksheet may carry. Asked for at the API rather than
#: filtered afterwards, so a page of results is not mostly discards.
LICENCES = "cc0,pdm,by,by-sa"


class OpenverseSource:
    name = "openverse"

    def __init__(self, client: httpx.AsyncClient, token: str | None = None) -> None:
        self._http = client
        self._token = token

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        headers = {"Authorization": f"Bearer {self._token}"} if self._token else {}
        body = await fetch_json(
            self._http,
            API,
            params={
                "q": subject,
                "license": LICENCES,
                "page_size": str(max(1, min(limit, 20))),
                "mature": "false",
            },
            headers=headers,
            source=self.name,
        )
        out: list[Candidate] = []
        for item in items(body, "results"):
            if (candidate := _candidate(item)) is not None:
                out.append(candidate)
        return out


def _candidate(item: Any) -> Candidate | None:
    if not isinstance(item, dict):
        return None
    url = item.get("thumbnail") or item.get("url")
    if not isinstance(url, str) or not url:
        return None
    licence = read_licence(
        str(item.get("license") or ""),
        attribution=str(item.get("creator") or ""),
        url=str(item.get("license_url") or ""),
    )
    if not licence.usable:
        return None
    return Candidate(
        url=url,
        source=OpenverseSource.name,
        title=str(item.get("title") or ""),
        licence=licence,
        width=int(item.get("width") or 0),
        height=int(item.get("height") or 0),
        mime=str(item.get("filetype") or ""),
        page_url=str(item.get("foreign_landing_url") or ""),
    )


__all__ = ["API", "LICENCES", "OpenverseSource"]
