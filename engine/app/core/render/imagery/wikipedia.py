"""Wikipedia: the picture an encyclopaedia chose to represent the subject (#402).

Commons search asks "which files mention these words?" and answers with file names, which is a
weak signal — a file called ``Fig3b.png`` is unsearchable and ``Toothbrush.jpg`` matches a
query about teeth. Wikipedia asks a better question: "which article is this about?" Each
article has a *lead image*, the one picture chosen to represent the topic, and for curriculum
subjects that is almost always exactly the picture a worksheet wants.

Only the lead images are taken. An earlier version of this pulled every picture off the
matching articles, which found far more candidates and chose badly among them: each one
inherited the article's title for scoring, so a photograph of a toothbrush on the "Human tooth"
article scored as highly as the diagram of a canine. One picture per article, and that
picture's own article title, is both the smaller claim and the accurate one.

Two requests, never more: one to find the articles and their lead images, one to fetch those
files' licences and thumbnails. The files are Commons files reached through the local wiki's
foreign repository, so this keeps working from a host that cannot reach Commons directly.
"""

from __future__ import annotations

import re
from typing import Any

import httpx

from app.core.render.imagery.base import Candidate, read_licence
from app.core.render.imagery.fetch import fetch_json, items

API = "https://en.wikipedia.org/w/api.php"
THUMB_WIDTH = 480
#: Articles to consider. Past the first few, search has stopped being about the subject.
ARTICLES = 4


class WikipediaSource:
    name = "wikipedia"

    def __init__(self, client: httpx.AsyncClient) -> None:
        self._http = client

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        found = await fetch_json(
            self._http,
            API,
            params={
                "action": "query",
                "format": "json",
                "formatversion": "2",
                "generator": "search",
                "gsrsearch": subject,
                "gsrlimit": str(ARTICLES),
                "gsrnamespace": "0",
                "prop": "pageimages",
                "piprop": "name",  # the File: title of the article's lead image
                "pilimit": str(ARTICLES),
            },
            source=self.name,
        )
        # The lead image's file name, against the article it represents.
        leads: dict[str, str] = {}
        for page in items(found, "query", "pages"):
            if not isinstance(page, dict):
                continue
            name, title = page.get("pageimage"), page.get("title")
            if isinstance(name, str) and name and isinstance(title, str) and title:
                leads.setdefault(f"File:{name}", title)
        if not leads:
            return []

        body = await fetch_json(
            self._http,
            API,
            params={
                "action": "query",
                "format": "json",
                "formatversion": "2",
                "titles": "|".join(leads),
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": str(THUMB_WIDTH),
                "iiextmetadatafilter": "LicenseShortName|License|Artist|Credit|LicenseUrl",
            },
            source=self.name,
        )
        out: list[Candidate] = []
        for page in items(body, "query", "pages"):
            if not isinstance(page, dict):
                continue
            article = leads.get(str(page.get("title") or ""))
            if article and (candidate := _candidate(page, article)) is not None:
                out.append(candidate)
        return out[:limit]


def _candidate(page: dict[str, Any], article: str) -> Candidate | None:
    info = (page.get("imageinfo") or [{}])[0]
    if not isinstance(info, dict):
        return None
    url = info.get("thumburl") or info.get("url")
    if not isinstance(url, str) or not url:
        return None
    mime = str(info.get("mime") or "")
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
        source=WikipediaSource.name,
        # The article's title, not the file's: this picture is what the article is about, and
        # "Canine tooth" says that where "Gray996.png" says nothing.
        title=article,
        licence=licence,
        width=int(info.get("thumbwidth") or info.get("width") or 0),
        height=int(info.get("thumbheight") or info.get("height") or 0),
        mime=mime,
        page_url=str(info.get("descriptionurl") or ""),
    )


def _meta(meta: dict[str, Any], key: str) -> str:
    entry = meta.get(key)
    value = entry.get("value") if isinstance(entry, dict) else entry
    if not isinstance(value, str):
        return ""
    return re.sub(r"<[^>]+>", " ", value).strip()


__all__ = ["API", "ARTICLES", "THUMB_WIDTH", "WikipediaSource"]
