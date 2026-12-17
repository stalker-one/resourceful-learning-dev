"""``sync_curriculum``: the hub's tree → the ``rh_*`` mirror, idempotently.

Two phases, deliberately separate:

1. **Fetch** the whole tree into memory (key stages → year groups → subjects → units → topics,
   plus the availability edges each (key stage, year group) exposes). Any failure here aborts the
   run before a single row is written, so the mirror is never half-updated.
2. **Apply** in one transaction: upsert rows whose content changed, delete rows the hub no longer
   returns (set difference on ids, children first via FK cascades), record the run.

A second run against an unchanged hub writes nothing but the run record — that is the
idempotence the acceptance criteria ask for. One run at a time per process (``asyncio.Lock``);
the scheduler's ``max_instances=1`` guards the same thing at the job level.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import Database
from app.core.errors import EngineError
from app.hub.client import (
    HubClient,
    HubKeyStage,
    HubResponseError,
    HubSubject,
    HubTopic,
    HubUnit,
    HubYearGroup,
)
from app.hub.models import (
    RhAvailability,
    RhKeyStage,
    RhSubject,
    RhSyncRun,
    RhTopic,
    RhUnit,
    RhYearGroup,
)

log = logging.getLogger(__name__)

JOB_CURRICULUM = "curriculum"

Edge = tuple[str, str, int, int | None]  # (key stage, year group, subject id, unit id | None)


class SyncAlreadyRunningError(EngineError):
    status_code = 409
    code = "SYNC_ALREADY_RUNNING"


@dataclass(slots=True)
class CurriculumSnapshot:
    """Everything one fetch saw, keyed for upserts."""

    key_stages: dict[str, HubKeyStage] = field(default_factory=dict)
    year_groups: dict[str, HubYearGroup] = field(default_factory=dict)
    subjects: dict[int, HubSubject] = field(default_factory=dict)
    units: dict[int, HubUnit] = field(default_factory=dict)
    topics: dict[int, HubTopic] = field(default_factory=dict)
    edges: set[Edge] = field(default_factory=set)
    requests: int = 0

    def totals(self) -> dict[str, int]:
        return {
            "key_stages": len(self.key_stages),
            "year_groups": len(self.year_groups),
            "subjects": len(self.subjects),
            "units": len(self.units),
            "topics": len(self.topics),
            "availability": len(self.edges),
        }


# --- Phase 1: fetch -----------------------------------------------------------------------------


async def fetch_curriculum(client: HubClient) -> CurriculumSnapshot:
    """Walks the hub tree breadth-first; the client's semaphore bounds concurrency."""
    snapshot = CurriculumSnapshot()

    key_stages = await client.list_key_stages()
    snapshot.requests += 1
    for stage in key_stages:
        snapshot.key_stages[stage.code] = stage

    year_lists = await asyncio.gather(*(client.list_year_groups(s.code) for s in key_stages))
    snapshot.requests += len(key_stages)
    pairs: list[tuple[str, str]] = []
    for stage, years in zip(key_stages, year_lists, strict=True):
        for year in years:
            # A year group code is global (Year 10 belongs to one key stage); if the hub ever
            # repeats one across key stages, the first key stage wins and the edge is still kept.
            snapshot.year_groups.setdefault(year.code, year)
            pairs.append((stage.code, year.code))

    subject_lists = await asyncio.gather(*(client.list_subjects(ks, yg) for ks, yg in pairs))
    snapshot.requests += len(pairs)
    unit_requests: list[tuple[str, str, int]] = []
    for (ks, yg), subjects in zip(pairs, subject_lists, strict=True):
        for subject in subjects:
            snapshot.subjects.setdefault(subject.id, subject)
            snapshot.edges.add((ks, yg, subject.id, None))
            unit_requests.append((ks, yg, subject.id))

    unit_lists = await asyncio.gather(
        *(client.list_units(subject_id, ks, yg) for ks, yg, subject_id in unit_requests)
    )
    snapshot.requests += len(unit_requests)
    for (ks, yg, subject_id), units in zip(unit_requests, unit_lists, strict=True):
        for unit in units:
            snapshot.units.setdefault(unit.id, unit)
            snapshot.edges.add((ks, yg, subject_id, unit.id))

    unit_ids = sorted(snapshot.units)
    topic_lists = await asyncio.gather(*(client.list_topics(unit_id) for unit_id in unit_ids))
    snapshot.requests += len(unit_ids)
    for topics in topic_lists:
        for topic in topics:
            snapshot.topics.setdefault(topic.id, topic)

    # Units that named a subject we never listed (or topics naming a foreign unit) would break the
    # FKs; keep the mirror consistent by attaching them to the parent we fetched them under.
    _reconcile_parents(snapshot)
    _refuse_empty(snapshot)
    return snapshot


def _refuse_empty(snapshot: CurriculumSnapshot) -> None:
    """A hub that answers with an empty level must never prune the mirror.

    Pruning is by set difference, so an outage or a shape change that yields no key stages,
    subjects or topics would otherwise look like "everything was deleted upstream".
    """
    totals = snapshot.totals()
    empty = [level for level in ("key_stages", "subjects", "topics") if totals[level] == 0]
    if empty:
        raise HubResponseError(
            "The Resource Hub returned an empty curriculum level; refusing to apply it",
            details={"empty": empty, "totals": totals},
        )


def _reconcile_parents(snapshot: CurriculumSnapshot) -> None:
    for unit_id, unit in list(snapshot.units.items()):
        if unit.subject_id not in snapshot.subjects:
            parent = next((edge[2] for edge in snapshot.edges if edge[3] == unit_id), None)
            if parent is None:
                del snapshot.units[unit_id]
                continue
            snapshot.units[unit_id] = HubUnit(
                id=unit.id,
                name=unit.name,
                subject_id=parent,
                sort_order=unit.sort_order,
                raw=unit.raw,
            )
    for topic_id, topic in list(snapshot.topics.items()):
        if topic.unit_id not in snapshot.units:
            del snapshot.topics[topic_id]


# --- Phase 2: apply -----------------------------------------------------------------------------


@dataclass(slots=True)
class TableCounts:
    total: int = 0
    written: int = 0
    pruned: int = 0

    def as_dict(self) -> dict[str, int]:
        return {"total": self.total, "written": self.written, "pruned": self.pruned}


async def apply_snapshot(
    session: AsyncSession, snapshot: CurriculumSnapshot, *, now: datetime | None = None
) -> dict[str, dict[str, int]]:
    """Upserts changed rows and prunes vanished ones. Runs inside the caller's transaction."""
    now = now or datetime.now(UTC)
    counts: dict[str, TableCounts] = {}

    counts["key_stages"] = await _upsert(
        session,
        RhKeyStage,
        [
            {"code": ks.code, "name": ks.name, "sort_order": ks.sort_order, "raw": ks.raw}
            for ks in snapshot.key_stages.values()
        ],
        key="code",
        compare=("name", "sort_order", "raw"),
        now=now,
    )
    counts["year_groups"] = await _upsert(
        session,
        RhYearGroup,
        [
            {
                "code": yg.code,
                "key_stage_code": yg.key_stage_code,
                "name": yg.name,
                "sort_order": yg.sort_order,
                "raw": yg.raw,
            }
            for yg in snapshot.year_groups.values()
            if yg.key_stage_code in snapshot.key_stages
        ],
        key="code",
        compare=("key_stage_code", "name", "sort_order", "raw"),
        now=now,
    )
    counts["subjects"] = await _upsert(
        session,
        RhSubject,
        [
            {"id": s.id, "name": s.name, "slug": s.slug, "raw": s.raw}
            for s in snapshot.subjects.values()
        ],
        key="id",
        compare=("name", "slug", "raw"),
        now=now,
    )
    counts["units"] = await _upsert(
        session,
        RhUnit,
        [
            {
                "id": u.id,
                "subject_id": u.subject_id,
                "name": u.name,
                "sort_order": u.sort_order,
                "raw": u.raw,
            }
            for u in snapshot.units.values()
        ],
        key="id",
        compare=("subject_id", "name", "sort_order", "raw"),
        now=now,
    )
    counts["topics"] = await _upsert(
        session,
        RhTopic,
        [
            {
                "id": t.id,
                "unit_id": t.unit_id,
                "name": t.name,
                "objectives": list(t.objectives),
                "sort_order": t.sort_order,
                "raw": t.raw,
            }
            for t in snapshot.topics.values()
        ],
        key="id",
        compare=("unit_id", "name", "objectives", "sort_order", "raw"),
        now=now,
    )
    counts["availability"] = await _sync_edges(session, snapshot, now)

    # Prune children first so nothing is deleted twice through a cascade in the counts.
    counts["topics"].pruned = await _prune(session, RhTopic, RhTopic.id, snapshot.topics)
    counts["units"].pruned = await _prune(session, RhUnit, RhUnit.id, snapshot.units)
    counts["subjects"].pruned = await _prune(session, RhSubject, RhSubject.id, snapshot.subjects)
    counts["year_groups"].pruned = await _prune(
        session, RhYearGroup, RhYearGroup.code, snapshot.year_groups
    )
    counts["key_stages"].pruned = await _prune(
        session, RhKeyStage, RhKeyStage.code, snapshot.key_stages
    )
    return {name: c.as_dict() for name, c in counts.items()}


async def _upsert(
    session: AsyncSession,
    model: type[Any],
    rows: list[dict[str, Any]],
    *,
    key: str,
    compare: tuple[str, ...],
    now: datetime,
) -> TableCounts:
    """INSERT … ON CONFLICT DO UPDATE, but only where a compared column actually differs."""
    counts = TableCounts(total=len(rows))
    if not rows:
        return counts
    table = model.__table__
    for chunk in _chunks(rows, 500):
        statement = insert(table).values([{**row, "synced_at": now} for row in chunk])
        excluded = statement.excluded
        changed = [
            getattr(table.c, col).is_distinct_from(getattr(excluded, col)) for col in compare
        ]
        where = changed[0]
        for clause in changed[1:]:
            where = where | clause
        statement = statement.on_conflict_do_update(
            index_elements=[key],
            set_={
                **{col: getattr(excluded, col) for col in compare},
                "synced_at": excluded.synced_at,
            },
            where=where,
        )
        result = await session.execute(statement)
        counts.written += _rowcount(result)
    return counts


def _rowcount(result: Any) -> int:
    """Rows a DML statement touched (``CursorResult.rowcount``; -1 or None means unknown)."""
    count = getattr(result, "rowcount", None)
    return int(count) if isinstance(count, int) and count > 0 else 0


async def _prune(session: AsyncSession, model: type[Any], column: Any, keep: dict[Any, Any]) -> int:
    statement = delete(model)
    if keep:
        statement = statement.where(column.notin_(list(keep)))
    result = await session.execute(statement)
    return _rowcount(result)


async def _sync_edges(
    session: AsyncSession, snapshot: CurriculumSnapshot, now: datetime
) -> TableCounts:
    wanted = {
        edge
        for edge in snapshot.edges
        if edge[0] in snapshot.key_stages
        and edge[1] in snapshot.year_groups
        and edge[2] in snapshot.subjects
        and (edge[3] is None or edge[3] in snapshot.units)
    }
    existing = {
        (row.key_stage_code, row.year_group_code, row.subject_id, row.unit_id): row.id
        for row in (await session.execute(select(RhAvailability))).scalars()
    }
    counts = TableCounts(total=len(wanted))
    stale_ids = [row_id for edge, row_id in existing.items() if edge not in wanted]
    if stale_ids:
        for chunk in _chunks(stale_ids, 1000):
            result = await session.execute(
                delete(RhAvailability).where(RhAvailability.id.in_(chunk))
            )
            counts.pruned += _rowcount(result)
    new_rows: list[dict[str, Any]] = [
        {
            "key_stage_code": ks,
            "year_group_code": yg,
            "subject_id": subject_id,
            "unit_id": unit_id,
            "synced_at": now,
        }
        for (ks, yg, subject_id, unit_id) in sorted(
            wanted - existing.keys(), key=lambda e: (e[0], e[1], e[2], e[3] or 0)
        )
    ]
    for rows in _chunks(new_rows, 500):
        await session.execute(insert(RhAvailability).values(rows))
        counts.written += len(rows)
    return counts


def _chunks[T](items: list[T], size: int) -> Iterable[list[T]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]


# --- The job ------------------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class SyncStatus:
    """What health and the admin endpoint report; built from the newest run rows."""

    state: str  # not_run | running | ok | failed
    last_run_at: datetime | None = None
    last_status: str | None = None
    last_success_at: datetime | None = None
    counts: dict[str, Any] = field(default_factory=dict)
    error: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "state": self.state,
            "last_run_at": _iso(self.last_run_at),
            "last_status": self.last_status,
            "last_success_at": _iso(self.last_success_at),
            "counts": self.counts,
            "error": self.error,
        }


class CurriculumSync:
    """Runs ``sync_curriculum`` for one process: guard, run record, status cache."""

    def __init__(self, client: HubClient, db: Database) -> None:
        self._client = client
        self._db = db
        self._lock = asyncio.Lock()
        self._status: SyncStatus | None = None

    @property
    def running(self) -> bool:
        return self._lock.locked()

    async def run(self, *, trigger: str = "schedule") -> RhSyncRun:
        """One full sync. Raises :class:`SyncAlreadyRunningError` if one is in flight."""
        if self._lock.locked():
            raise SyncAlreadyRunningError("A curriculum sync is already running")
        async with self._lock:
            return await self._run(trigger)

    async def run_scheduled(self) -> None:
        """Scheduler entry point: never raises (the run record carries the failure)."""
        try:
            await self.run(trigger="schedule")
        except SyncAlreadyRunningError:
            log.info("curriculum sync skipped: previous run still in progress")
        except Exception:
            log.exception("curriculum sync crashed")

    async def status(self) -> SyncStatus:
        """Cached after a run in this process; loaded from ``rh_sync_runs`` before that."""
        if self.running:
            base = self._status or await self._load_status()
            return SyncStatus(
                state="running",
                last_run_at=base.last_run_at,
                last_status=base.last_status,
                last_success_at=base.last_success_at,
                counts=base.counts,
                error=base.error,
            )
        if self._status is None:
            self._status = await self._load_status()
        return self._status

    async def _run(self, trigger: str) -> RhSyncRun:
        run = RhSyncRun(job=JOB_CURRICULUM, status="running", trigger=trigger)
        async with self._db.session() as session:
            session.add(run)
        log.info("curriculum sync started", extra={"run_id": str(run.id), "trigger": trigger})
        started = datetime.now(UTC)
        try:
            snapshot = await fetch_curriculum(self._client)
            async with self._db.session() as session:
                counts = await apply_snapshot(session, snapshot, now=started)
                stored = await session.get(RhSyncRun, run.id)
                assert stored is not None
                stored.status = "ok"
                stored.finished_at = datetime.now(UTC)
                stored.counts = {**counts, "requests": snapshot.requests}
                run = stored
            log.info(
                "curriculum sync finished",
                extra={
                    "run_id": str(run.id),
                    "seconds": round((datetime.now(UTC) - started).total_seconds(), 1),
                    "counts": run.counts,
                },
            )
        except Exception as exc:
            message = _short(_describe(exc))
            async with self._db.session() as session:
                stored = await session.get(RhSyncRun, run.id)
                if stored is not None:
                    stored.status = "failed"
                    stored.finished_at = datetime.now(UTC)
                    stored.error = message
                    run = stored
            # One line an alert can key on; the mirror is untouched (fetch failed before apply,
            # or apply rolled back).
            log.error(
                "curriculum sync failed",
                extra={"run_id": str(run.id), "trigger": trigger, "error": message},
            )
            self._status = _status_from(run, self._status)
            raise
        self._status = _status_from(run, self._status)
        return run

    async def _load_status(self) -> SyncStatus:
        try:
            async with self._db.session() as session:
                latest = (
                    await session.execute(
                        select(RhSyncRun)
                        .where(RhSyncRun.job == JOB_CURRICULUM, RhSyncRun.status != "running")
                        .order_by(RhSyncRun.started_at.desc())
                        .limit(1)
                    )
                ).scalar_one_or_none()
                success = (
                    await session.execute(
                        select(RhSyncRun)
                        .where(RhSyncRun.job == JOB_CURRICULUM, RhSyncRun.status == "ok")
                        .order_by(RhSyncRun.started_at.desc())
                        .limit(1)
                    )
                ).scalar_one_or_none()
        except Exception:
            log.warning("could not load sync status", exc_info=True)
            return SyncStatus(state="not_run")
        if latest is None:
            return SyncStatus(state="not_run")
        return SyncStatus(
            state=latest.status,
            last_run_at=latest.started_at,
            last_status=latest.status,
            last_success_at=success.started_at if success else None,
            counts=(success.counts if success else {}),
            error=latest.error,
        )


def _status_from(run: RhSyncRun, previous: SyncStatus | None) -> SyncStatus:
    ok = run.status == "ok"
    return SyncStatus(
        state=run.status,
        last_run_at=run.started_at,
        last_status=run.status,
        last_success_at=run.started_at if ok else (previous.last_success_at if previous else None),
        counts=run.counts if ok else (previous.counts if previous else {}),
        error=run.error,
    )


def _describe(exc: BaseException) -> str:
    if isinstance(exc, EngineError):
        return f"{exc.code}: {exc.message}" + (f" {exc.details}" if exc.details else "")
    return f"{type(exc).__name__}: {exc}"


def _short(text: str, limit: int = 1000) -> str:
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


__all__ = [
    "JOB_CURRICULUM",
    "CurriculumSnapshot",
    "CurriculumSync",
    "SyncAlreadyRunningError",
    "SyncStatus",
    "apply_snapshot",
    "fetch_curriculum",
]
