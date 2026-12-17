"""Thin, typed client for the Resource Hub API (``hub.resourcefullearning.co.uk/api``).

The hub is the only curriculum source for new tools (ADR-0002). This module knows the endpoints,
the Bearer key, retries and pagination — and nothing about PostgreSQL; ``sync.py`` turns what it
returns into the mirror.

Recorded shapes (2026-09-19, live hub): every list is wrapped as ``{"data": [...]}``; key stages
and year groups are **plain strings** (``["KS1", …]``, ``["Year 7", …]``, ``KS4`` → ``["GCSE"]``,
``KS5`` → ``["A levels", "T Levels"]``); subjects are ``{"id", "name"}``; units and topics are
``{"id", "title"}`` (units add ``unitNumber``); topics carry no objectives. Records are still
normalised from the common spellings (``id`` / ``_id``, ``name`` / ``title``, ``order`` /
``sortOrder`` …) and the untouched object travels along as ``raw``, so a hub-side change shows
up in the mirror before it breaks anything. ``tests/test_hub_live.py`` re-records the shapes.
"""

from __future__ import annotations

import asyncio
import logging
import random
from collections.abc import AsyncIterator, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.core.errors import EngineError

log = logging.getLogger(__name__)

_RETRYABLE_STATUS = frozenset({408, 425, 429, 500, 502, 503, 504})
#: ``v1/resources`` caps ``limit`` at 100 hub-side however large a value is sent, and the page
#: size has to match the cap or :meth:`HubClient.paginate` reads a short page as the last one.
_RESOURCE_PAGE_SIZE = 100
_LIST_KEYS = (
    "data",
    "items",
    "results",
    "keyStages",
    "keystages",
    "years",
    "yearGroups",
    "subjects",
    "units",
    "topics",
    "resources",
)


# --- Errors -----------------------------------------------------------------------------------


class HubError(EngineError):
    """The hub could not be reached or answered with an error after retries."""

    status_code = 502
    code = "HUB_UNAVAILABLE"


class HubAuthError(HubError):
    """The API key was rejected; retrying cannot help."""

    code = "HUB_UNAUTHORIZED"


class HubResponseError(HubError):
    """The hub answered 2xx with something we cannot read as the expected record."""

    code = "HUB_BAD_RESPONSE"


class HubNotConfiguredError(EngineError):
    status_code = 503
    code = "HUB_NOT_CONFIGURED"


# --- Records ------------------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class HubKeyStage:
    code: str
    name: str
    sort_order: int = 0
    raw: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class HubYearGroup:
    code: str
    name: str
    key_stage_code: str
    sort_order: int = 0
    raw: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class HubSubject:
    id: int
    name: str
    slug: str | None = None
    raw: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class HubUnit:
    id: int
    name: str
    subject_id: int
    sort_order: int = 0
    raw: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class HubTopic:
    id: int
    name: str
    unit_id: int
    objectives: tuple[str, ...] = ()
    sort_order: int = 0
    raw: dict[str, Any] = field(default_factory=dict)


# --- Client -------------------------------------------------------------------------------------


class HubClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        *,
        timeout_seconds: float = 30.0,
        max_retries: int = 3,
        concurrency: int = 4,
        backoff_base_seconds: float = 0.5,
        backoff_max_seconds: float = 8.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not base_url:
            msg = "HubClient needs a base URL"
            raise ValueError(msg)
        if not api_key:
            msg = "HubClient needs an API key"
            raise ValueError(msg)
        self._max_retries = max(0, max_retries)
        self._backoff_base = backoff_base_seconds
        self._backoff_max = backoff_max_seconds
        self._semaphore = asyncio.Semaphore(max(1, concurrency))
        self._http = httpx.AsyncClient(
            base_url=base_url.rstrip("/") + "/",
            headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
            timeout=httpx.Timeout(timeout_seconds),
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._http.aclose()

    # --- Curriculum ------------------------------------------------------------------------

    async def list_key_stages(self) -> list[HubKeyStage]:
        items = await self.get_list("v1/curriculum/keystages")
        return [_key_stage(item, index) for index, item in enumerate(items)]

    async def list_year_groups(self, key_stage: str) -> list[HubYearGroup]:
        items = await self.get_list("v1/curriculum/years", {"keyStage": key_stage})
        return [_year_group(item, key_stage, index) for index, item in enumerate(items)]

    async def list_subjects(self, key_stage: str, year_group: str) -> list[HubSubject]:
        items = await self.get_list(
            "v1/curriculum/subjects", {"keyStage": key_stage, "yearGroup": year_group}
        )
        return [_subject(item) for item in items]

    async def list_units(self, subject_id: int, key_stage: str, year_group: str) -> list[HubUnit]:
        items = await self.get_list(
            "v1/curriculum/units",
            {"subjectId": subject_id, "keyStage": key_stage, "yearGroup": year_group},
        )
        return [_unit(item, subject_id, index) for index, item in enumerate(items)]

    async def list_topics(self, unit_id: int) -> list[HubTopic]:
        items = await self.get_list("v1/curriculum/topics", {"unitId": unit_id})
        return [_topic(item, unit_id, index) for index, item in enumerate(items)]

    # --- Resources -------------------------------------------------------------------------

    async def list_resources(
        self,
        *,
        key_stage: str | None = None,
        year_group: str | None = None,
        subject: str | None = None,
        max_items: int = 5_000,
    ) -> list[dict[str, Any]]:
        """Every published resource — worksheets, PowerPoints, videos (#399).

        Recorded against the live hub 2026-10-22: an item is ``{id, title, description,
        resourceType, keyStage, yearGroup, subject, unitTitle, topicTitle, fileUrl, youtubeUrl,
        externalUrl, tags, createdAt}``. Only ``keyStage`` / ``yearGroup`` / ``subject`` are
        honoured as filters — ``topicTitle`` and ``search`` are accepted and ignored, returning
        the unfiltered first page, so the topic has to be matched on the way out.

        **Paged, and the page size is not ours to choose.** ``limit`` is capped hub-side at 100
        however large a value is asked for, and the envelope carries ``total`` / ``totalPages``
        beside the data — 2,564 resources over 26 pages on 2026-10-23. A single request returns
        under four per cent of the curriculum, so every page is walked. ``max_items`` is a
        backstop against a hub that paginates for ever, not a page size.
        """
        base: dict[str, Any] = {}
        for key, value in (
            ("keyStage", key_stage),
            ("yearGroup", year_group),
            ("subject", subject),
        ):
            if value:
                base[key] = value

        out: list[dict[str, Any]] = []
        seen: set[int] = set()
        async for item in self.paginate("v1/resources", base, page_size=_RESOURCE_PAGE_SIZE):
            # A resource published while we page shifts the window and repeats a row. The hub
            # orders newest first, so that is the common case rather than the odd one.
            ident = item.get("id")
            if isinstance(ident, int):
                if ident in seen:
                    continue
                seen.add(ident)
            out.append(item)
            if len(out) >= max_items:
                log.warning("hub resource listing hit the %d-item cap", max_items)
                break
        return out

    # --- Generic ---------------------------------------------------------------------------

    async def get_json(self, path: str, params: Mapping[str, Any] | None = None) -> Any:
        """GET with the key, retries on 429 / 5xx / transport failures, JSON body back."""
        attempt = 0
        while True:
            try:
                async with self._semaphore:
                    response = await self._http.get(path, params=params)
            except httpx.HTTPError as exc:
                if attempt >= self._max_retries:
                    raise HubError(
                        "Could not reach the Resource Hub",
                        details={"path": path, "reason": type(exc).__name__},
                    ) from exc
                await self._sleep(attempt, path)
                attempt += 1
                continue

            if response.status_code in (401, 403):
                raise HubAuthError(
                    "The Resource Hub rejected the API key",
                    details={"status": response.status_code},
                )
            if response.status_code in _RETRYABLE_STATUS and attempt < self._max_retries:
                await self._sleep(attempt, path, response.status_code)
                attempt += 1
                continue
            if response.status_code >= 400:
                raise HubError(
                    "The Resource Hub returned an error",
                    details={"path": path, "status": response.status_code},
                )
            try:
                return response.json()
            except ValueError as exc:
                raise HubResponseError(
                    "The Resource Hub returned a non-JSON body", details={"path": path}
                ) from exc

    async def get_list(
        self, path: str, params: Mapping[str, Any] | None = None
    ) -> list[dict[str, Any]]:
        body = await self.get_json(path, params)
        return unwrap_list(body, path)

    async def paginate(
        self,
        path: str,
        params: Mapping[str, Any] | None = None,
        *,
        page_size: int = 100,
        max_pages: int = 10_000,
    ) -> AsyncIterator[dict[str, Any]]:
        """Yields every item of a ``?page&limit`` collection (resources, #43), page by page.

        Stops when a page is empty, shorter than ``page_size``, or the envelope says it was the
        last (``totalPages`` / ``hasMore`` / ``nextPage``).
        """
        page = 1
        while page <= max_pages:
            body = await self.get_json(path, {**(params or {}), "page": page, "limit": page_size})
            items = unwrap_list(body, path)
            for item in items:
                yield item
            if not items or len(items) < page_size or _is_last_page(body, page):
                return
            page += 1

    async def _sleep(self, attempt: int, path: str, status: int | None = None) -> None:
        delay = random.uniform(0, min(self._backoff_max, self._backoff_base * 2**attempt))  # noqa: S311
        log.info(
            "hub request retrying",
            extra={
                "path": path,
                "attempt": attempt + 1,
                "status": status,
                "delay_s": round(delay, 2),
            },
        )
        await asyncio.sleep(delay)


# --- Shape normalisation --------------------------------------------------------------------------


def unwrap_list(body: Any, path: str = "") -> list[dict[str, Any]]:
    """A bare list, or the first list-valued key of an envelope (``data``, ``items`` …).

    Items that are plain strings (the hub's key stages and year groups) become
    ``{"code": s, "name": s}``; anything that is neither a string nor an object is dropped.
    """
    if isinstance(body, list):
        return _records(body)
    if isinstance(body, dict):
        for key in _LIST_KEYS:
            value = body.get(key)
            if isinstance(value, list):
                return _records(value)
        # Nested envelope: {"data": {"items": [...]}}
        inner = body.get("data")
        if isinstance(inner, dict):
            return unwrap_list(inner, path)
    raise HubResponseError(
        "The Resource Hub answered with an unexpected shape", details={"path": path}
    )


def _records(items: list[Any]) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for item in items:
        if isinstance(item, dict):
            records.append(item)
        elif isinstance(item, str) and item.strip():
            records.append({"code": item.strip(), "name": item.strip()})
    return records


def _is_last_page(body: Any, page: int) -> bool:
    if not isinstance(body, dict):
        return True
    meta: dict[str, Any] = body["meta"] if isinstance(body.get("meta"), dict) else body
    pagination: dict[str, Any] = (
        meta["pagination"] if isinstance(meta.get("pagination"), dict) else meta
    )
    # A row count and a page size are the two numbers the hub cannot be wrong about without
    # contradicting the rows it just sent, so they are read before any "is there more" flag.
    # One recorded run of ``v1/resources`` answered a full page of 100 with ``totalPages: 1``
    # beside ``total: 2564``, and believing that flag mirrored 4% of the curriculum.
    total = _first(pagination, "total", "totalItems", "totalCount", "count")
    limit = _first(pagination, "limit", "perPage", "per_page", "pageSize")
    if isinstance(total, int) and isinstance(limit, int) and limit > 0:
        return page * limit >= total
    total_pages = _first(pagination, "totalPages", "pages", "pageCount", "last_page")
    if isinstance(total_pages, int):
        return page >= total_pages
    has_more = _first(pagination, "hasMore", "has_more", "hasNextPage")
    if isinstance(has_more, bool):
        return not has_more
    next_page = _first(pagination, "nextPage", "next_page", "next")
    # A null "next" pointer is an explicit "no more"; an absent one says nothing.
    return next_page is None and any(k in pagination for k in ("nextPage", "next_page", "next"))


def _first(obj: Mapping[str, Any], *keys: str) -> Any:
    for key in keys:
        if key in obj and obj[key] is not None:
            return obj[key]
    return None


def _text(obj: Mapping[str, Any], *keys: str) -> str | None:
    value = _first(obj, *keys)
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _int(obj: Mapping[str, Any], *keys: str) -> int | None:
    value = _first(obj, *keys)
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _order(obj: Mapping[str, Any], default: int) -> int:
    value = _int(obj, "order", "sortOrder", "sort_order", "position", "sequence", "rank")
    return default if value is None else value


def _require(value: Any, what: str, obj: Mapping[str, Any]) -> Any:
    if value is None:
        raise HubResponseError(
            f"A Resource Hub {what} record is missing its identity",
            details={"keys": sorted(str(k) for k in obj)},
        )
    return value


def _key_stage(obj: Mapping[str, Any], index: int) -> HubKeyStage:
    code = _require(_text(obj, "code", "key", "keyStage", "slug", "id", "name"), "key stage", obj)
    return HubKeyStage(
        code=code,
        name=_text(obj, "name", "title", "label") or code,
        sort_order=_order(obj, index),
        raw=dict(obj),
    )


def _year_group(obj: Mapping[str, Any], key_stage: str, index: int) -> HubYearGroup:
    code = _require(_text(obj, "code", "key", "yearGroup", "slug", "name", "id"), "year group", obj)
    return HubYearGroup(
        code=code,
        name=_text(obj, "name", "title", "label") or code,
        key_stage_code=_text(obj, "keyStage", "key_stage", "keyStageCode") or key_stage,
        sort_order=_order(obj, index),
        raw=dict(obj),
    )


def _subject(obj: Mapping[str, Any]) -> HubSubject:
    identity = _require(_int(obj, "id", "_id", "subjectId"), "subject", obj)
    return HubSubject(
        id=identity,
        name=_text(obj, "name", "title", "label") or f"Subject {identity}",
        slug=_text(obj, "slug", "code", "key"),
        raw=dict(obj),
    )


def _unit(obj: Mapping[str, Any], subject_id: int, index: int) -> HubUnit:
    identity = _require(_int(obj, "id", "_id", "unitId"), "unit", obj)
    return HubUnit(
        id=identity,
        name=_text(obj, "name", "title", "label") or f"Unit {identity}",
        subject_id=_int(obj, "subjectId", "subject_id") or subject_id,
        sort_order=_order(obj, index),
        raw=dict(obj),
    )


def _topic(obj: Mapping[str, Any], unit_id: int, index: int) -> HubTopic:
    identity = _require(_int(obj, "id", "_id", "topicId"), "topic", obj)
    return HubTopic(
        id=identity,
        name=_text(obj, "name", "title", "label") or f"Topic {identity}",
        unit_id=_int(obj, "unitId", "unit_id") or unit_id,
        objectives=_objectives(obj),
        sort_order=_order(obj, index),
        raw=dict(obj),
    )


def _objectives(obj: Mapping[str, Any]) -> tuple[str, ...]:
    value = _first(obj, "objectives", "learningObjectives", "learning_objectives", "outcomes")
    if isinstance(value, str):
        return tuple(line.strip() for line in value.splitlines() if line.strip())
    if not isinstance(value, Sequence):
        return ()
    out: list[str] = []
    for item in value:
        if isinstance(item, str) and item.strip():
            out.append(item.strip())
        elif isinstance(item, Mapping):
            text = _text(item, "text", "name", "title", "description", "objective")
            if text:
                out.append(text)
    return tuple(out)


__all__ = [
    "HubAuthError",
    "HubClient",
    "HubError",
    "HubKeyStage",
    "HubNotConfiguredError",
    "HubResponseError",
    "HubSubject",
    "HubTopic",
    "HubUnit",
    "HubYearGroup",
    "unwrap_list",
]
