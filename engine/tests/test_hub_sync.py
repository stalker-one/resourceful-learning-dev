"""Curriculum sync against a real PostgreSQL (``-m db``) and the fake hub.

Acceptance for #41: a fresh database is populated by one run, a second run writes nothing but
the run record, a topic removed from the hub disappears on the next run, and a failing fetch
leaves the mirror untouched with a ``failed`` run row.
"""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import AsyncIterator

import pytest
from sqlalchemy import func, select

from app.core.db import Database
from app.hub.client import HubClient, HubError, HubResponseError
from app.hub.models import (
    RhAvailability,
    RhKeyStage,
    RhSubject,
    RhSyncRun,
    RhTopic,
    RhUnit,
    RhYearGroup,
)
from app.hub.sync import CurriculumSync, SyncAlreadyRunningError
from tests.hub_fake import FakeHub

pytestmark = pytest.mark.db


@pytest.fixture
async def db(migrated_url: str) -> AsyncIterator[Database]:
    database = Database(migrated_url)
    # Each test starts from an empty mirror; cascades clear the children.
    async with database.session() as session:
        for model in (RhSyncRun, RhKeyStage, RhSubject):
            await session.execute(model.__table__.delete())
    try:
        yield database
    finally:
        await database.dispose()


@pytest.fixture
def hub() -> FakeHub:
    return FakeHub()


@pytest.fixture
async def sync(hub: FakeHub, db: Database) -> AsyncIterator[CurriculumSync]:
    client = HubClient(**hub.client_kwargs())
    try:
        yield CurriculumSync(client, db)
    finally:
        await client.aclose()


async def _counts(db: Database) -> dict[str, int]:
    async with db.session() as session:
        out = {}
        for name, model in (
            ("key_stages", RhKeyStage),
            ("year_groups", RhYearGroup),
            ("subjects", RhSubject),
            ("units", RhUnit),
            ("topics", RhTopic),
            ("availability", RhAvailability),
        ):
            out[name] = (
                await session.execute(select(func.count()).select_from(model))
            ).scalar_one()
        return out


async def test_first_sync_populates_the_full_tree(sync: CurriculumSync, db: Database) -> None:
    run = await sync.run(trigger="manual")

    assert run.status == "ok"
    assert run.trigger == "manual"
    assert run.finished_at is not None
    assert await _counts(db) == {
        "key_stages": 2,
        "year_groups": 3,
        "subjects": 3,
        "units": 5,
        "topics": 7,
        "availability": 11,
    }
    assert run.counts["topics"] == {"total": 7, "written": 7, "pruned": 0}
    assert run.counts["availability"] == {"total": 11, "written": 11, "pruned": 0}
    assert run.counts["requests"] == 16

    async with db.session() as session:
        topic = await session.get(RhTopic, 431)
        assert topic is not None
        assert topic.unit_id == 88
        assert topic.objectives == ["Solve by factorising", "Solve using the formula"]
        assert topic.raw["title"] == "Quadratic equations"
        cells = await session.get(RhTopic, 827)
        assert cells is not None and cells.objectives == []
        year = await session.get(RhYearGroup, "GCSE")
        assert year is not None and year.key_stage_code == "KS4"
        stage = await session.get(RhKeyStage, "KS3")
        assert stage is not None and stage.name == "KS3"
        edges = (
            await session.execute(
                select(RhAvailability.unit_id).where(
                    RhAvailability.key_stage_code == "KS4",
                    RhAvailability.year_group_code == "GCSE",
                    RhAvailability.subject_id == 15,
                )
            )
        ).scalars()
        assert sorted(edges, key=lambda u: u or 0) == [None, 88]

    status = await sync.status()
    assert status.state == "ok"
    assert status.last_success_at == run.started_at
    assert status.counts["topics"]["total"] == 7


async def test_second_sync_writes_nothing_but_the_run_record(
    sync: CurriculumSync, db: Database
) -> None:
    first = await sync.run()
    before = await _synced_at_snapshot(db)

    second = await sync.run()

    assert second.id != first.id
    assert second.status == "ok"
    for table, counts in second.counts.items():
        if table == "requests":
            continue
        assert counts["written"] == 0, table
        assert counts["pruned"] == 0, table
    assert await _synced_at_snapshot(db) == before  # row timestamps untouched
    async with db.session() as session:
        runs = (await session.execute(select(func.count()).select_from(RhSyncRun))).scalar_one()
    assert runs == 2


async def test_removed_topic_is_pruned_on_the_next_sync(
    sync: CurriculumSync, db: Database, hub: FakeHub
) -> None:
    await sync.run()
    hub.remove_topic(432)

    run = await sync.run()

    assert run.counts["topics"] == {"total": 6, "written": 0, "pruned": 1}
    async with db.session() as session:
        assert await session.get(RhTopic, 432) is None
        assert await session.get(RhTopic, 431) is not None


async def test_changed_rows_are_rewritten_and_vanished_subtrees_cascade(
    sync: CurriculumSync, db: Database, hub: FakeHub
) -> None:
    await sync.run()
    hub.rename_unit(225, "UNIT 1: Breathing, gas exchange and respiration")
    hub.remove_subject_from_year("KS4", "GCSE", 15)  # Mathematics (15) leaves GCSE

    run = await sync.run()

    assert run.counts["units"]["written"] == 1  # the rename
    assert run.counts["subjects"]["pruned"] == 1  # subject 15 was only offered there
    assert run.counts["units"]["pruned"] == 1  # unit 88 with it
    assert run.counts["topics"]["pruned"] == 2  # topics 431 + 432 with that
    assert run.counts["availability"]["pruned"] == 2  # subject edge + unit edge
    async with db.session() as session:
        unit = await session.get(RhUnit, 225)
        assert unit is not None and unit.name == "UNIT 1: Breathing, gas exchange and respiration"
        assert await session.get(RhSubject, 15) is None
        assert await session.get(RhTopic, 431) is None
    assert (await _counts(db))["availability"] == 9


async def test_fetch_failure_leaves_the_mirror_untouched(
    sync: CurriculumSync, db: Database, hub: FakeHub
) -> None:
    await sync.run()
    before = await _counts(db)

    hub.remove_topic(432)
    hub.fail_next["v1/curriculum/topics"] = deque([500] * 100)  # every attempt, every unit

    with pytest.raises(HubError):
        await sync.run(trigger="manual")

    assert await _counts(db) == before  # 432 is still there: nothing was applied
    async with db.session() as session:
        failed = (
            await session.execute(
                select(RhSyncRun).where(RhSyncRun.status == "failed").order_by(RhSyncRun.started_at)
            )
        ).scalar_one()
    assert failed.error is not None and "HUB_UNAVAILABLE" in failed.error
    assert failed.finished_at is not None

    status = await sync.status()
    assert status.state == "failed"
    assert status.last_success_at is not None
    assert status.counts["topics"]["total"] == 7  # counts still describe the last success
    assert status.error == failed.error


async def test_empty_hub_answer_never_prunes_the_mirror(
    sync: CurriculumSync, db: Database, hub: FakeHub
) -> None:
    await sync.run()
    before = await _counts(db)
    hub.remove_key_stages()  # an outage or a shape change that yields nothing

    with pytest.raises(HubResponseError):
        await sync.run()

    assert await _counts(db) == before
    status = await sync.status()
    assert status.state == "failed"
    assert status.error is not None and "HUB_BAD_RESPONSE" in status.error


async def test_only_one_run_at_a_time(sync: CurriculumSync) -> None:
    first = asyncio.create_task(sync.run())
    await asyncio.sleep(0)
    assert sync.running
    with pytest.raises(SyncAlreadyRunningError):
        await sync.run()
    assert (await sync.status()).state == "running"
    run = await first
    assert run.status == "ok"
    assert not sync.running


async def test_status_is_loaded_from_previous_runs_after_a_restart(
    sync: CurriculumSync, db: Database, hub: FakeHub
) -> None:
    await sync.run()
    fresh = CurriculumSync(HubClient(**hub.client_kwargs()), db)
    status = await fresh.status()
    assert status.state == "ok"
    assert status.last_success_at is not None
    assert status.counts["units"]["total"] == 5


async def _synced_at_snapshot(db: Database) -> list[tuple[str, object]]:
    async with db.session() as session:
        rows = (await session.execute(select(RhTopic.id, RhTopic.synced_at))).all()
        rows += (await session.execute(select(RhUnit.id, RhUnit.synced_at))).all()
        rows += (await session.execute(select(RhKeyStage.code, RhKeyStage.synced_at))).all()
    return sorted((str(k), v) for k, v in rows)
