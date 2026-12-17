"""Job runner (``-m db``): lifecycle, SSE with ``Last-Event-ID`` resume, cancellation,
concurrency cap, and the failure path — plus a scaffolded tool running as a job end to end."""

from __future__ import annotations

import asyncio
import contextlib
import json
import shutil
import uuid
from collections.abc import AsyncIterator, Iterator
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.db import Database
from app.core.jobs import JobRunner, _describe
from app.core.llm import FakeProvider, LlmService, Usage
from app.core.models import EngineJob, GenerationCache
from app.core.pipeline import PipelineEvent, PipelineResult, ToolOutputRejectedError
from app.hub.client import HubClient
from app.hub.models import RhKeyStage, RhSubject, RhSyncRun
from app.hub.sync import CurriculumSync
from app.main import create_app
from app.scaffold import TOOLS_DIR, names, scaffold_tool
from app.tools._example import ExampleDraft
from tests.conftest import TEST_SECRET, make_settings
from tests.hub_fake import FakeHub

pytestmark = pytest.mark.db

HEADERS = {"x-service-secret": TEST_SECRET}
USER = {"x-user-context": '{"user_id": "u1", "role": "teacher", "school_id": "s1"}'}
OTHER = {"x-user-context": '{"user_id": "u2", "role": "student", "school_id": "s1"}'}
ADMIN = {"x-user-context": '{"user_id": "root", "role": "platform_admin", "school_id": "s1"}'}


@pytest.fixture
async def db(migrated_url: str) -> AsyncIterator[Database]:
    database = Database(migrated_url)
    async with database.session() as session:
        for model in (EngineJob, GenerationCache, RhSyncRun, RhKeyStage, RhSubject):
            await session.execute(model.__table__.delete())
    try:
        yield database
    finally:
        await database.dispose()


def fake_result(text: str = "ok") -> PipelineResult[ExampleDraft]:
    return PipelineResult(
        output=ExampleDraft(title=text, questions=[{"prompt": "p", "answer": "a"}]),  # type: ignore[list-item]
        findings=[],
        repairs=0,
        cached=False,
        usage=Usage(1, 1),
    )


def slow_work(steps: int, delay: float = 0.02, *, fail: bool = False) -> Any:
    async def work(sink: Any) -> PipelineResult[ExampleDraft]:
        for index in range(steps):
            await sink(PipelineEvent(stage=f"s{index}", percent=index * 10, message=None))
            await asyncio.sleep(delay)
        if fail:
            raise ToolOutputRejectedError("bad", details={"findings": []})
        return fake_result()

    return work


# --- runner --------------------------------------------------------------------------------------


async def test_job_lifecycle_streams_events_and_persists_the_row(db: Database) -> None:
    runner = JobRunner(db, concurrency=2)
    state = await runner.submit("example", slow_work(3), request={"count": 3})
    seen = [e async for e in runner.events(state.id)]
    assert [e.event for e in seen] == ["progress"] * 3 + ["done"]
    assert [e.seq for e in seen] == [1, 2, 3, 4]
    assert seen[-1].data["result"]["output"]["title"] == "ok"

    row = await runner.get(state.id)
    assert row.status == "succeeded" and row.percent == 100
    assert row.result and row.result["output"]["title"] == "ok"
    assert row.started_at is not None and row.finished_at is not None

    # Late subscriber with Last-Event-ID gets only what it missed.
    late = [e async for e in runner.events(state.id, since=2)]
    assert [e.seq for e in late] == [3, 4]


async def test_failure_is_recorded_and_streamed(db: Database) -> None:
    runner = JobRunner(db)
    state = await runner.submit("example", slow_work(1, fail=True), request={})
    seen = [e async for e in runner.events(state.id)]
    assert [e.event for e in seen] == ["progress", "error"]
    assert seen[-1].data["code"] == "TOOL_OUTPUT_REJECTED"
    row = await runner.get(state.id)
    assert row.status == "failed" and row.error and row.error["code"] == "TOOL_OUTPUT_REJECTED"


async def test_cancellation(db: Database) -> None:
    runner = JobRunner(db)
    state = await runner.submit("example", slow_work(50, delay=0.05), request={})
    await asyncio.sleep(0.12)
    assert await runner.cancel(state.id) is True
    assert await runner.cancel(state.id) is False  # already terminal
    row = await runner.get(state.id)
    assert row.status == "cancelled" and row.finished_at is not None
    seen = [e async for e in runner.events(state.id)]
    assert seen[-1].event == "cancelled"


async def test_concurrency_cap_serialises_jobs(db: Database) -> None:
    runner = JobRunner(db, concurrency=1)
    running = 0
    peak = 0

    def work_factory() -> Any:
        async def work(sink: Any) -> PipelineResult[ExampleDraft]:
            nonlocal running, peak
            running += 1
            peak = max(peak, running)
            await asyncio.sleep(0.05)
            running -= 1
            return fake_result()

        return work

    states = [await runner.submit("example", work_factory(), request={"n": i}) for i in range(3)]
    assert runner.active == 3
    for state in states:
        assert state.task is not None
        await state.task
    assert peak == 1
    assert runner.active == 0


async def test_events_for_a_job_this_process_does_not_hold(db: Database) -> None:
    async with db.session() as session:
        session.add(EngineJob(tool="example", status="succeeded", percent=100, result={"x": 1}))
        job_id = (await session.execute(select(EngineJob.id))).scalar_one()
    runner = JobRunner(db)
    seen = [e async for e in runner.events(job_id)]
    assert [(e.seq, e.event) for e in seen] == [(0, "done")]
    assert seen[0].data["result"] == {"x": 1}


@pytest.mark.db
@pytest.mark.asyncio
async def test_a_restart_fails_the_jobs_the_last_process_was_running(db: Database) -> None:
    """A job is a task in one process; when that process goes, nobody waits for ever (#217)."""
    async with db.session() as session:
        session.add(EngineJob(tool="example", status="running", percent=40))
        session.add(EngineJob(tool="example", status="queued"))
        session.add(EngineJob(tool="example", status="succeeded", percent=100, result={"x": 1}))
        await session.commit()

    runner = JobRunner(db)
    assert await runner.reap_orphans() == 2
    # Nothing left to reap on the next start.
    assert await runner.reap_orphans() == 0

    async with db.session() as session:
        rows = (await session.execute(select(EngineJob))).scalars().all()
    by_status = sorted(row.status for row in rows)
    assert by_status == ["failed", "failed", "succeeded"]
    failed = [row for row in rows if row.status == "failed"]
    assert all(row.error and row.error["code"] == "ENGINE_RESTARTED" for row in failed)
    assert all(row.finished_at is not None for row in failed)


# --- routes ---------------------------------------------------------------------------------------


def _parse_sse(text: str) -> list[dict[str, Any]]:
    out = []
    for block in text.strip().split("\n\n"):
        if block.startswith(":"):
            out.append({"comment": block})
            continue
        fields = dict(line.split(": ", 1) for line in block.split("\n"))
        fields["data"] = json.loads(fields["data"])
        out.append(fields)
    return out


def test_job_routes_get_stream_resume_cancel_and_scoping(migrated_url: str) -> None:
    settings = make_settings(database_url=migrated_url, jobs_heartbeat_seconds=0.05)
    app = create_app(settings)
    with TestClient(app) as client:
        runner: JobRunner = app.state.jobs
        user = {"user_id": "u1", "role": "teacher", "school_id": "s1"}
        from app.core.auth import UserContext

        state = client.portal.call(
            lambda: runner.submit(
                "example",
                slow_work(3, delay=0.08),
                request={},
                user=UserContext.model_validate(user),
            )
        )
        job_id = str(state.id)

        got = client.get(f"/jobs/{job_id}", headers={**HEADERS, **USER})
        assert got.status_code == 200
        assert got.json()["tool"] == "example" and got.json()["userId"] == "u1"
        assert client.get(f"/jobs/{job_id}", headers={**HEADERS, **OTHER}).status_code == 403
        assert client.get(f"/jobs/{job_id}", headers={**HEADERS, **ADMIN}).status_code == 200
        assert client.get(f"/jobs/{job_id}").status_code == 401
        assert client.get(f"/jobs/{uuid.uuid4()}", headers=HEADERS).status_code == 404
        assert client.get("/jobs/not-a-uuid", headers=HEADERS).status_code == 404

        # Full stream: progress events, at least one heartbeat, then done.
        stream = client.get(f"/jobs/{job_id}/events", headers={**HEADERS, **USER})
        assert stream.status_code == 200
        assert stream.headers["content-type"].startswith("text/event-stream")
        assert stream.headers["x-accel-buffering"] == "no"
        events = _parse_sse(stream.text)
        assert any("comment" in e for e in events)
        real = [e for e in events if "comment" not in e]
        assert [e["event"] for e in real] == ["progress", "progress", "progress", "done"]
        assert [e["id"] for e in real] == ["1", "2", "3", "4"]

        # Reconnect after the second event: nothing lost, nothing repeated.
        resumed = client.get(
            f"/jobs/{job_id}/events", headers={**HEADERS, **USER, "Last-Event-ID": "2"}
        )
        again = [e for e in _parse_sse(resumed.text) if "comment" not in e]
        assert [e["id"] for e in again] == ["3", "4"]

        # Cancel a fresh running job.
        second = client.portal.call(
            lambda: runner.submit("example", slow_work(50, delay=0.05), request={})
        )
        res = client.delete(f"/jobs/{second.id}", headers=HEADERS)
        assert res.status_code == 200 and res.json()["cancelled"] is True
        assert client.delete(f"/jobs/{second.id}", headers=HEADERS).status_code == 409
        assert client.get("/health").json()["checks"]["jobs"] == "ok"


# --- a scaffolded tool as a job -------------------------------------------------------------------


@pytest.fixture
def probe_tool() -> Iterator[Path]:
    target = TOOLS_DIR / names("zz-job-probe")["snake"]
    shutil.rmtree(target, ignore_errors=True)
    try:
        yield scaffold_tool("zz-job-probe", docs_dir=None)
    finally:
        shutil.rmtree(target, ignore_errors=True)


def test_scaffolded_tool_generate_runs_as_a_job(probe_tool: Path, migrated_url: str) -> None:
    async def seed() -> None:
        database = Database(migrated_url)
        client = HubClient(**FakeHub().client_kwargs())
        try:
            await CurriculumSync(client, database).run(trigger="manual")
        finally:
            await client.aclose()
            await database.dispose()

    asyncio.run(seed())
    settings = make_settings(
        database_url=migrated_url,
        features_enabled="zz-job-probe",
        llm_provider="fake",
        jobs_heartbeat_seconds=0.05,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        provider: FakeProvider = app.state.llm.provider
        assert isinstance(app.state.llm, LlmService)
        provider.queue_json(
            {
                "title": "Cells",
                "items": [{"prompt": "What is a cell?", "answer": "The basic unit of life"}],
            }
        )
        body = {
            "curriculum": {
                "keyStage": "KS3",
                "yearGroup": "Year 7",
                "subjectId": 13,
                "unitId": 173,
                "topicId": 827,
            },
            "count": 1,
        }
        accepted = client.post(
            "/tools/zz-job-probe/generate", json=body, headers={**HEADERS, **USER}
        )
        assert accepted.status_code == 202, accepted.text
        job_id = accepted.json()["jobId"]

        stream = client.get(f"/jobs/{job_id}/events", headers={**HEADERS, **USER})
        real = [e for e in _parse_sse(stream.text) if "comment" not in e]
        assert [e["data"]["stage"] for e in real if e["event"] == "progress"][:2] == [
            "context",
            "context",
        ]
        assert real[-1]["event"] == "done"
        assert real[-1]["data"]["result"]["output"]["title"] == "Cells"

        row = client.get(f"/jobs/{job_id}", headers={**HEADERS, **USER}).json()
        assert row["status"] == "succeeded" and row["percent"] == 100

        # Inline mode still works, and reuses the cached validated output (no second model call).
        inline = client.post(
            "/tools/zz-job-probe/generate",
            params={"wait": "true"},
            json=body,
            headers={**HEADERS, **USER},
        )
        assert inline.status_code == 200, inline.text
        assert inline.json()["draft"]["title"] == "Cells"
        assert provider.pending == 0

        # A curriculum position that is not in the mirror is refused before any job is created.
        bad = client.post(
            "/tools/zz-job-probe/generate",
            json={**body, "curriculum": {**body["curriculum"], "topicId": 999999}},
            headers={**HEADERS, **USER},
        )
        assert bad.status_code == 422
        assert bad.json()["error"]["code"] == "ZZ_JOB_PROBE_INVALID_CURRICULUM"


@pytest.mark.asyncio
async def test_closing_a_stream_early_does_not_raise(monkeypatch: Any) -> None:
    """A client that goes away mid-stream closes its event source and logs nothing (#249).

    This pins the behaviour, not the bug: the production failure needs Starlette to cancel the
    response task around a real generator, which this does not reproduce — it passed before the
    fix as well. The fix itself is the standard pattern (wait for the cancellation to land before
    closing), and the log is the thing to watch to know it took.
    """
    from app.core import jobs_api

    started = asyncio.Event()
    closed: list[bool] = []

    # A real async generator, not a stand-in: only a real one raises "already running" when it is
    # closed mid-flight, which is the whole bug.
    async def never() -> AsyncIterator[Any]:
        try:
            started.set()
            await asyncio.sleep(3600)
            yield None
        finally:
            closed.append(True)

    source = never()
    runner = SimpleNamespace(events=lambda *_args, **_kwargs: source)

    errors: list[BaseException] = []
    loop = asyncio.get_running_loop()
    loop.set_exception_handler(lambda _loop, ctx: errors.append(ctx.get("exception", ctx)))

    stream = jobs_api._sse(runner, uuid.uuid4(), 0, heartbeat=0.01)
    pump = asyncio.ensure_future(_drain(stream))
    await asyncio.wait_for(started.wait(), timeout=2)

    # The client goes away: the task driving the response is cancelled while the generator is
    # parked on `anext`. That runs the generator's own `finally`, which is where the close
    # happened too early.
    pump.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await pump
    # Give the generator's finally a turn to run to completion.
    await asyncio.sleep(0)

    assert closed, "the event source should still be closed"
    assert not errors, f"a plain disconnect logged: {errors}"


async def _drain(stream: AsyncIterator[str]) -> None:
    with contextlib.suppress(asyncio.CancelledError, RuntimeError):
        async for _ in stream:
            pass


async def test_the_deadline_does_not_punish_waiting_in_the_queue(db: Database) -> None:
    """Waiting in the queue is not silence (#250).

    The clock starts when the work does. Otherwise a busy minute would fail everything queued
    behind it, which is the opposite of what a queue is for.
    """
    runner = JobRunner(db, concurrency=1, stall=0.4, ceiling=30.0)
    first = await runner.submit("example", slow_work(3, delay=0.05), request={})
    second = await runner.submit("example", slow_work(3, delay=0.05), request={})

    for state in (first, second):
        [_ async for _ in runner.events(state.id)]
        row = await runner.get(state.id)
        assert row.status == "succeeded", "a job that only waited should not time out"


async def test_a_slow_job_is_not_a_failed_job(db: Database) -> None:
    """Slow is not failed (#250).

    The clock measures silence, not duration. A job that keeps reporting runs as long as it needs
    to — a sheet with more questions, more figures, or a slower day at the model provider is still
    a working sheet, and cutting it off would throw away the work and the learner's time.
    """
    runner = JobRunner(db, stall=0.2, ceiling=30.0)

    async def slow_but_talking(sink: Any) -> Any:
        # Ten ticks at half the stall window: far longer than the stall clock, never silent.
        for index in range(10):
            await asyncio.sleep(0.1)
            await sink(PipelineEvent(stage="draft", percent=index * 5, message="still going"))
        return fake_result()

    state = await runner.submit("example", slow_but_talking, request={})
    seen = [e async for e in runner.events(state.id)]

    assert seen[-1].event == "done", "a job that kept talking must not be failed"
    row = await runner.get(state.id)
    assert row.status == "succeeded"


async def test_silence_is_what_fails_a_job(db: Database) -> None:
    """The same duration, with nothing reported, does fail."""
    runner = JobRunner(db, stall=0.2, ceiling=30.0)

    async def quiet(_sink: Any) -> Any:
        await asyncio.sleep(5)
        raise AssertionError("unreachable")

    state = await runner.submit("example", quiet, request={})
    seen = [e async for e in runner.events(state.id)]

    assert seen[-1].event == "error"
    assert seen[-1].data["code"] == "TIMEOUT"
    row = await runner.get(state.id)
    assert row.status == "failed" and row.finished_at is not None


async def test_a_failure_always_reaches_the_learner(db: Database) -> None:
    """The bug that made every failed generation hang for ever (#252).

    `_describe()` returns the error's `code` and `message`, and the old handler spread that
    straight into `logging`'s `extra`. `message` is a field `logging` keeps for itself, so
    building the record raised `KeyError` *inside the except handler* — before the row was ever
    written. The job stayed `running`, the stream never sent `error`, and the learner watched a
    spinner until someone restarted the engine.

    It only bit when the logger was listening, which is why the suite stayed green: a quiet
    logger returns before the record is built, and the tests were quiet. The guarantee worth
    pinning is not the log line but the outcome — a job that fails says so, every time.
    """
    runner = JobRunner(db)
    state = await runner.submit("example", slow_work(1, fail=True), request={})
    # Bounded on purpose: with the bug present the stream never ends, and a test that hangs stops
    # the suite instead of reporting the fault.
    seen = await asyncio.wait_for(_collect(runner, state.id), timeout=10)

    assert [e.event for e in seen] == ["progress", "error"]
    assert seen[-1].data["code"] == "TOOL_OUTPUT_REJECTED"
    assert seen[-1].data["message"], "the learner needs to be told what happened"

    row = await runner.get(state.id)
    assert row.status == "failed", "a failed job must never be left running"
    assert row.finished_at is not None


async def test_the_row_is_written_even_if_logging_blows_up(db: Database, monkeypatch: Any) -> None:
    """Telling the learner comes first; telling ourselves comes second.

    Whatever goes wrong while reporting a failure, the job still has to reach a terminal state —
    that is the difference between an error message and a spinner that never stops.
    """
    from app.core import jobs as jobs_module

    def explode(*_args: Any, **_kwargs: Any) -> None:
        raise RuntimeError("the logger is having a bad day")

    runner = JobRunner(db)
    state = await runner.submit("example", slow_work(1, fail=True), request={})
    monkeypatch.setattr(jobs_module.log, "warning", explode)
    seen = await asyncio.wait_for(_collect(runner, state.id), timeout=10)

    assert seen[-1].event == "error"
    row = await runner.get(state.id)
    assert row.status == "failed" and row.finished_at is not None


def test_an_error_never_carries_a_name_logging_reserves() -> None:
    """A guard against the whole class of bug, not just the one instance (#252)."""
    import logging as _logging

    blank = _logging.LogRecord("n", 20, "p", 1, "m", None, None)
    reserved = set(blank.__dict__) | {"message", "asctime"}
    described = _describe(ToolOutputRejectedError("nope", details={"findings": []}))
    assert "message" in described, "the shape this guards has not changed"
    # The handler must never hand these to `extra` — it maps them to its own names instead.
    assert reserved & set(described) == {"message"}


async def _collect(runner: JobRunner, job_id: uuid.UUID) -> list[Any]:
    return [event async for event in runner.events(job_id)]
