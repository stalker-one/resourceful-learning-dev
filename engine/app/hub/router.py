"""``/curriculum/*`` — the mirrored Resource Hub tree, read-only, for the server's curriculum proxy
and the client picker (ADR-0002: tools never query ``rh_*`` directly, they call this).

Every list is availability-aware: subjects for a (key stage, year group) are the ones the hub
offers there, units likewise — "different subjects for different year groups" falls out of the
``rh_availability`` edges rather than of any hardcoded list. Responses are camelCase (the caller
is JavaScript) and carry ``ETag`` / ``Last-Modified`` derived from the last successful sync, so
the server can answer ``If-None-Match`` with 304 for a mirror that has not changed.

Until the first sync has landed the routes answer 503 ``SYNC_PENDING`` — never an empty tree
that a picker would render as "no subjects".
"""

from __future__ import annotations

import hashlib
from collections.abc import Sequence
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel
from sqlalchemy import Integer, and_, cast, func, literal, literal_column, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import ServiceAuth
from app.core.db import get_session
from app.core.errors import EngineError, NotFoundError
from app.hub.models import (
    RhAvailability,
    RhKeyStage,
    RhSubject,
    RhSyncRun,
    RhTopic,
    RhUnit,
    RhYearGroup,
)
from app.hub.sync import JOB_CURRICULUM

router = APIRouter(prefix="/curriculum", tags=["curriculum"])

Session = Annotated[AsyncSession, Depends(get_session)]

SEARCH_LIMIT_DEFAULT = 20
SEARCH_LIMIT_MAX = 100


class SyncPendingError(EngineError):
    status_code = 503
    code = "SYNC_PENDING"


# --- Response models ------------------------------------------------------------------------------


class _Out(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class YearGroupOut(_Out):
    code: str
    name: str
    key_stage: str
    sort_order: int


class KeyStageOut(_Out):
    code: str
    name: str
    sort_order: int
    year_groups: list[YearGroupOut]


class SubjectOut(_Out):
    id: int
    name: str
    slug: str | None = None


class UnitOut(_Out):
    id: int
    subject_id: int
    name: str
    sort_order: int
    topic_count: int = 0


class TopicOut(_Out):
    id: int
    unit_id: int
    name: str
    objectives: list[str]
    sort_order: int


class AvailabilityOut(_Out):
    key_stage: str
    year_group: str


class TopicDetailOut(TopicOut):
    unit: UnitOut
    subject: SubjectOut
    available_in: list[AvailabilityOut]
    # Slide summaries attach with the RAG work (#43); empty until then, never invented.
    slide_summaries: list[str] = Field(default_factory=list)


class UnitDetailOut(UnitOut):
    """One unit with everything needed to label a deck written for the whole of it (#1020).

    The same shape as `TopicDetailOut` minus the topic, because the caller is the same caller
    doing the same job: a flashcard deck can now cover a unit rather than one topic inside it.
    """

    subject: SubjectOut
    available_in: list[AvailabilityOut]


class SearchHitOut(_Out):
    kind: str  # subject | unit | topic
    id: int
    name: str
    subject: SubjectOut
    unit: UnitOut | None = None
    available_in: list[AvailabilityOut]
    score: float


class SearchOut(_Out):
    query: str
    hits: list[SearchHitOut]
    total: int


# --- Mirror state, ETag / Last-Modified --------------------------------------------------------


class MirrorStamp:
    """When the mirror last changed, and the conditional-request plumbing built on it."""

    def __init__(self, last_modified: datetime) -> None:
        self.last_modified = last_modified

    def etag(self, request: Request) -> str:
        seed = f"{request.url.path}?{request.url.query}|{self.last_modified.isoformat()}"
        return 'W/"' + hashlib.sha1(seed.encode(), usedforsecurity=False).hexdigest()[:20] + '"'

    def not_modified(self, request: Request) -> Response | None:
        etag = self.etag(request)
        if request.headers.get("if-none-match") == etag:
            return Response(status_code=304, headers=self._headers(etag))
        return None

    def apply(self, request: Request, response: Response) -> None:
        for key, value in self._headers(self.etag(request)).items():
            response.headers[key] = value

    def _headers(self, etag: str) -> dict[str, str]:
        return {
            "ETag": etag,
            "Last-Modified": self.last_modified.strftime("%a, %d %b %Y %H:%M:%S GMT"),
            "Cache-Control": "private, max-age=60",
        }


async def require_mirror(session: Session) -> MirrorStamp:
    """503 ``SYNC_PENDING`` until a sync has populated the tree; otherwise the change stamp."""
    last_ok = (
        await session.execute(
            select(func.max(RhSyncRun.started_at)).where(
                RhSyncRun.job == JOB_CURRICULUM, RhSyncRun.status == "ok"
            )
        )
    ).scalar_one()
    populated = (await session.execute(select(RhKeyStage.code).limit(1))).first() is not None
    if last_ok is None or not populated:
        raise SyncPendingError(
            "The curriculum mirror is empty: the first Resource Hub sync has not completed yet"
        )
    return MirrorStamp(last_ok)


Mirror = Annotated[MirrorStamp, Depends(require_mirror)]


# --- Routes -------------------------------------------------------------------------------------


@router.get("/keystages", response_model=list[KeyStageOut])
async def list_key_stages(
    request: Request, response: Response, _: ServiceAuth, session: Session, mirror: Mirror
) -> Any:
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    stages = (
        (await session.execute(select(RhKeyStage).order_by(RhKeyStage.sort_order, RhKeyStage.code)))
        .scalars()
        .all()
    )
    years = (
        (
            await session.execute(
                select(RhYearGroup).order_by(RhYearGroup.sort_order, RhYearGroup.code)
            )
        )
        .scalars()
        .all()
    )
    by_stage: dict[str, list[YearGroupOut]] = {}
    for year in years:
        by_stage.setdefault(year.key_stage_code, []).append(_year_out(year))
    mirror.apply(request, response)
    return [
        KeyStageOut(
            code=s.code, name=s.name, sort_order=s.sort_order, year_groups=by_stage.get(s.code, [])
        )
        for s in stages
    ]


@router.get("/years", response_model=list[YearGroupOut])
async def list_year_groups(
    request: Request,
    response: Response,
    _: ServiceAuth,
    session: Session,
    mirror: Mirror,
    key_stage: Annotated[str, Query(alias="keyStage", min_length=1)],
) -> Any:
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    await _require_key_stage(session, key_stage)
    years = (
        (
            await session.execute(
                select(RhYearGroup)
                .where(RhYearGroup.key_stage_code == key_stage)
                .order_by(RhYearGroup.sort_order, RhYearGroup.code)
            )
        )
        .scalars()
        .all()
    )
    mirror.apply(request, response)
    return [_year_out(y) for y in years]


@router.get("/subjects", response_model=list[SubjectOut])
async def list_subjects(
    request: Request,
    response: Response,
    _: ServiceAuth,
    session: Session,
    mirror: Mirror,
    key_stage: Annotated[str | None, Query(alias="keyStage")] = None,
    year_group: Annotated[str | None, Query(alias="yearGroup")] = None,
) -> Any:
    """Subjects offered for the (key stage, year group); by key stage alone → the union of its
    years; without filters → every subject in the mirror."""
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    statement = select(RhSubject).order_by(RhSubject.name)
    if key_stage or year_group:
        edges = select(RhAvailability.subject_id).where(RhAvailability.unit_id.is_(None))
        if key_stage:
            await _require_key_stage(session, key_stage)
            edges = edges.where(RhAvailability.key_stage_code == key_stage)
        if year_group:
            edges = edges.where(RhAvailability.year_group_code == year_group)
        statement = statement.where(RhSubject.id.in_(edges))
    subjects = (await session.execute(statement)).scalars().all()
    mirror.apply(request, response)
    return [SubjectOut.model_validate(s) for s in subjects]


@router.get("/units", response_model=list[UnitOut])
async def list_units(
    request: Request,
    response: Response,
    _: ServiceAuth,
    session: Session,
    mirror: Mirror,
    subject_id: Annotated[int, Query(alias="subjectId")],
    key_stage: Annotated[str | None, Query(alias="keyStage")] = None,
    year_group: Annotated[str | None, Query(alias="yearGroup")] = None,
) -> Any:
    """Units of a subject; narrowed to the ones offered for the (key stage, year group) if given."""
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    if await session.get(RhSubject, subject_id) is None:
        raise NotFoundError(f"Subject {subject_id} is not in the curriculum mirror")
    statement = _units_with_counts().where(RhUnit.subject_id == subject_id)
    if key_stage or year_group:
        edges = select(RhAvailability.unit_id).where(
            RhAvailability.subject_id == subject_id, RhAvailability.unit_id.is_not(None)
        )
        if key_stage:
            edges = edges.where(RhAvailability.key_stage_code == key_stage)
        if year_group:
            edges = edges.where(RhAvailability.year_group_code == year_group)
        statement = statement.where(RhUnit.id.in_(edges))
    rows = (await session.execute(statement)).all()
    mirror.apply(request, response)
    return [_unit_out(unit, count) for unit, count in rows]


@router.get("/topics", response_model=list[TopicOut])
async def list_topics(
    request: Request,
    response: Response,
    _: ServiceAuth,
    session: Session,
    mirror: Mirror,
    unit_id: Annotated[int, Query(alias="unitId")],
) -> Any:
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    if await session.get(RhUnit, unit_id) is None:
        raise NotFoundError(f"Unit {unit_id} is not in the curriculum mirror")
    topics = (
        (
            await session.execute(
                select(RhTopic)
                .where(RhTopic.unit_id == unit_id)
                .order_by(RhTopic.sort_order, RhTopic.id)
            )
        )
        .scalars()
        .all()
    )
    mirror.apply(request, response)
    return [TopicOut.model_validate(t) for t in topics]


@router.get("/topics/{topic_id}", response_model=TopicDetailOut)
async def get_topic(
    request: Request,
    response: Response,
    _: ServiceAuth,
    session: Session,
    mirror: Mirror,
    topic_id: int,
) -> Any:
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    topic = await session.get(RhTopic, topic_id)
    if topic is None:
        raise NotFoundError(f"Topic {topic_id} is not in the curriculum mirror")
    unit_row = (await session.execute(_units_with_counts().where(RhUnit.id == topic.unit_id))).one()
    unit, count = unit_row
    subject = await session.get(RhSubject, unit.subject_id)
    assert subject is not None  # FK guarantees it
    available = await _availability_of_unit(session, unit.id)
    mirror.apply(request, response)
    return TopicDetailOut(
        id=topic.id,
        unit_id=topic.unit_id,
        name=topic.name,
        objectives=list(topic.objectives),
        sort_order=topic.sort_order,
        unit=_unit_out(unit, count),
        subject=SubjectOut.model_validate(subject),
        available_in=available,
    )


@router.get("/units/{unit_id}", response_model=UnitDetailOut)
async def get_unit(
    request: Request,
    response: Response,
    _: ServiceAuth,
    session: Session,
    mirror: Mirror,
    unit_id: int,
) -> Any:
    """One unit, for a deck written across the whole of it rather than one topic (#1020)."""
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    row = (await session.execute(_units_with_counts().where(RhUnit.id == unit_id))).one_or_none()
    if row is None:
        raise NotFoundError(f"Unit {unit_id} is not in the curriculum mirror")
    unit, count = row
    subject = await session.get(RhSubject, unit.subject_id)
    assert subject is not None  # FK guarantees it
    available = await _availability_of_unit(session, unit.id)
    mirror.apply(request, response)
    base = _unit_out(unit, count)
    return UnitDetailOut(
        **base.model_dump(),
        subject=SubjectOut.model_validate(subject),
        available_in=available,
    )


@router.get("/search", response_model=SearchOut)
async def search(
    request: Request,
    response: Response,
    _: ServiceAuth,
    session: Session,
    mirror: Mirror,
    q: Annotated[str, Query(min_length=2, max_length=200)],
    key_stage: Annotated[str | None, Query(alias="keyStage")] = None,
    year_group: Annotated[str | None, Query(alias="yearGroup")] = None,
    subject_id: Annotated[int | None, Query(alias="subjectId")] = None,
    limit: Annotated[int, Query(ge=1, le=SEARCH_LIMIT_MAX)] = SEARCH_LIMIT_DEFAULT,
) -> Any:
    """Full-text search over topic, unit and subject names (PostgreSQL ``websearch_to_tsquery``
    plus a substring fallback), narrowed by availability filters."""
    if (cached := mirror.not_modified(request)) is not None:
        return cached
    query = q.strip()
    hits = await _search(session, query, key_stage, year_group, subject_id, limit)
    mirror.apply(request, response)
    return SearchOut(query=query, hits=hits, total=len(hits))


# --- Helpers ------------------------------------------------------------------------------------


def _year_out(year: RhYearGroup) -> YearGroupOut:
    return YearGroupOut(
        code=year.code, name=year.name, key_stage=year.key_stage_code, sort_order=year.sort_order
    )


def _unit_out(unit: RhUnit, topic_count: int) -> UnitOut:
    return UnitOut(
        id=unit.id,
        subject_id=unit.subject_id,
        name=unit.name,
        sort_order=unit.sort_order,
        topic_count=topic_count,
    )


def _units_with_counts() -> Any:
    counts = select(RhTopic.unit_id, func.count().label("n")).group_by(RhTopic.unit_id).subquery()
    return (
        select(RhUnit, func.coalesce(counts.c.n, 0))
        .outerjoin(counts, counts.c.unit_id == RhUnit.id)
        .order_by(RhUnit.sort_order, RhUnit.name)
    )


async def _require_key_stage(session: AsyncSession, code: str) -> None:
    if await session.get(RhKeyStage, code) is None:
        raise NotFoundError(f"Key stage {code!r} is not in the curriculum mirror")


async def _availability_of_unit(session: AsyncSession, unit_id: int) -> list[AvailabilityOut]:
    rows = (
        await session.execute(
            select(RhAvailability.key_stage_code, RhAvailability.year_group_code)
            .where(RhAvailability.unit_id == unit_id)
            .order_by(RhAvailability.key_stage_code, RhAvailability.year_group_code)
        )
    ).all()
    return [AvailabilityOut(key_stage=ks, year_group=yg) for ks, yg in rows]


def _match(column: Any, query: str) -> tuple[Any, Any]:
    """(predicate, rank) for one name column: full-text match OR case-insensitive substring."""
    # The config must be an inline literal: a bound parameter arrives as varchar, not regconfig.
    config: Any = literal_column("'english'")
    vector = func.to_tsvector(config, column)
    tsquery = func.websearch_to_tsquery(config, query)
    predicate = or_(vector.op("@@")(tsquery), column.ilike(f"%{query}%"))
    # Prefix matches rank above mid-word ones; a full-text hit ranks above a bare substring.
    rank = func.ts_rank(vector, tsquery) + cast(column.ilike(f"{query}%"), Integer) * 0.5
    return predicate, rank


async def _search(
    session: AsyncSession,
    query: str,
    key_stage: str | None,
    year_group: str | None,
    subject_id: int | None,
    limit: int,
) -> list[SearchHitOut]:
    # Units offered under the requested filters (all units when no filter is given).
    edges = select(RhAvailability.unit_id).where(RhAvailability.unit_id.is_not(None))
    if key_stage:
        edges = edges.where(RhAvailability.key_stage_code == key_stage)
    if year_group:
        edges = edges.where(RhAvailability.year_group_code == year_group)
    if subject_id is not None:
        edges = edges.where(RhAvailability.subject_id == subject_id)
    filtered = bool(key_stage or year_group or subject_id is not None)

    topic_pred, topic_rank = _match(RhTopic.name, query)
    unit_pred, unit_rank = _match(RhUnit.name, query)
    subject_pred, subject_rank = _match(RhSubject.name, query)

    topics = (
        select(
            literal("topic").label("kind"),
            RhTopic.id.label("id"),
            RhTopic.name.label("name"),
            RhUnit.id.label("unit_id"),
            RhSubject.id.label("subject_id"),
            (topic_rank + 1.0).label("score"),
        )
        .join(RhUnit, RhUnit.id == RhTopic.unit_id)
        .join(RhSubject, RhSubject.id == RhUnit.subject_id)
        .where(topic_pred)
    )
    units = (
        select(
            literal("unit").label("kind"),
            RhUnit.id.label("id"),
            RhUnit.name.label("name"),
            RhUnit.id.label("unit_id"),
            RhSubject.id.label("subject_id"),
            (unit_rank + 0.5).label("score"),
        )
        .join(RhSubject, RhSubject.id == RhUnit.subject_id)
        .where(unit_pred)
    )
    subjects = select(
        literal("subject").label("kind"),
        RhSubject.id.label("id"),
        RhSubject.name.label("name"),
        cast(literal(None), RhUnit.id.type).label("unit_id"),
        RhSubject.id.label("subject_id"),
        subject_rank.label("score"),
    ).where(subject_pred)
    if filtered:
        topics = topics.where(RhUnit.id.in_(edges))
        units = units.where(RhUnit.id.in_(edges))
        subject_edges = select(RhAvailability.subject_id).where(RhAvailability.unit_id.is_(None))
        if key_stage:
            subject_edges = subject_edges.where(RhAvailability.key_stage_code == key_stage)
        if year_group:
            subject_edges = subject_edges.where(RhAvailability.year_group_code == year_group)
        if subject_id is not None:
            subject_edges = subject_edges.where(RhAvailability.subject_id == subject_id)
        subjects = subjects.where(RhSubject.id.in_(subject_edges))

    union = topics.union_all(units, subjects).subquery("hits")
    rows = (
        await session.execute(
            select(union).order_by(union.c.score.desc(), union.c.kind, union.c.name).limit(limit)
        )
    ).all()
    if not rows:
        return []

    unit_ids = {row.unit_id for row in rows if row.unit_id is not None}
    subject_ids = {row.subject_id for row in rows}
    units_by_id = {
        unit.id: _unit_out(unit, count)
        for unit, count in (
            await session.execute(_units_with_counts().where(RhUnit.id.in_(unit_ids)))
        ).all()
    }
    subjects_by_id = {
        s.id: SubjectOut.model_validate(s)
        for s in (await session.execute(select(RhSubject).where(RhSubject.id.in_(subject_ids))))
        .scalars()
        .all()
    }
    availability = await _availability_index(session, unit_ids, subject_ids)

    hits: list[SearchHitOut] = []
    for row in rows:
        where = (
            availability["unit"].get(row.unit_id, [])
            if row.unit_id is not None
            else availability["subject"].get(row.subject_id, [])
        )
        hits.append(
            SearchHitOut(
                kind=row.kind,
                id=row.id,
                name=row.name,
                subject=subjects_by_id[row.subject_id],
                unit=units_by_id.get(row.unit_id) if row.unit_id is not None else None,
                available_in=where,
                score=round(float(row.score), 4),
            )
        )
    return hits


async def _availability_index(
    session: AsyncSession, unit_ids: Sequence[int] | set[int], subject_ids: Sequence[int] | set[int]
) -> dict[str, dict[int, list[AvailabilityOut]]]:
    index: dict[str, dict[int, list[AvailabilityOut]]] = {"unit": {}, "subject": {}}
    rows = (
        await session.execute(
            select(
                RhAvailability.key_stage_code,
                RhAvailability.year_group_code,
                RhAvailability.subject_id,
                RhAvailability.unit_id,
            )
            .where(
                or_(
                    RhAvailability.unit_id.in_(list(unit_ids) or [0]),
                    and_(
                        RhAvailability.unit_id.is_(None),
                        RhAvailability.subject_id.in_(list(subject_ids) or [0]),
                    ),
                )
            )
            .order_by(RhAvailability.key_stage_code, RhAvailability.year_group_code)
        )
    ).all()
    for ks, yg, subject, unit in rows:
        target = (
            index["unit"].setdefault(unit, [])
            if unit is not None
            else (index["subject"].setdefault(subject, []))
        )
        target.append(AvailabilityOut(key_stage=ks, year_group=yg))
    return index


__all__ = ["SyncPendingError", "require_mirror", "router"]
