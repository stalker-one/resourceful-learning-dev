"""The generation pipeline end to end (``-m db``): a wrong maths answer is flagged, repaired and
verified; the repair loop is bounded; events are ordered; the cache short-circuits a repeat."""

from __future__ import annotations

from collections.abc import AsyncIterator

import pytest
from sqlalchemy import func, select

from app.core.db import Database
from app.core.llm import FakeProvider, LlmService
from app.core.metrics import Metrics
from app.core.models import GenerationCache
from app.core.pipeline import PipelineEvent, RunOptions, ToolOutputRejectedError, run
from app.hub.client import HubClient
from app.hub.models import RhKeyStage, RhSubject, RhSyncRun
from app.hub.sync import CurriculumSync
from app.tools._example import ExampleRequest, ExampleTool
from tests.hub_fake import FakeHub

pytestmark = pytest.mark.db

REQUEST = ExampleRequest(
    key_stage="KS3", year_group="Year 7", subject_id=9, unit_id=300, topic_id=1001, count=2
)
GOOD = {
    "title": "Place value",
    "questions": [
        {"prompt": "Work out 3/4 of 24", "answer": "18", "expression": "3/4 * 24", "marks": 1},
        {
            "prompt": "Solve x^2 - 5x + 6 = 0",
            "answer": "x = 2 or x = 3",
            "expression": "x^2-5x+6=0",
            "marks": 1,
        },
    ],
}
WRONG = {
    **GOOD,
    "questions": [GOOD["questions"][0], {**GOOD["questions"][1], "answer": "x = 2"}],
}


@pytest.fixture
async def db(migrated_url: str) -> AsyncIterator[Database]:
    database = Database(migrated_url)
    async with database.session() as session:
        for model in (GenerationCache, RhSyncRun, RhKeyStage, RhSubject):
            await session.execute(model.__table__.delete())
    hub = FakeHub()
    client = HubClient(**hub.client_kwargs())
    try:
        await CurriculumSync(client, database).run(trigger="manual")
        yield database
    finally:
        await client.aclose()
        await database.dispose()


class Recorder:
    def __init__(self) -> None:
        self.events: list[PipelineEvent] = []

    async def __call__(self, event: PipelineEvent) -> None:
        self.events.append(event)


async def test_wrong_maths_answer_is_flagged_repaired_and_verified(db: Database) -> None:
    provider = FakeProvider().queue_json(WRONG).queue_json(GOOD)
    llm = LlmService(provider)
    metrics = Metrics()
    events = Recorder()
    async with db.session() as session:
        result = await run(
            ExampleTool(),
            REQUEST,
            session=session,
            llm=llm,
            metrics=metrics,
            options=RunOptions(on_event=events),
        )

    assert result.repairs == 1
    assert not result.cached
    assert result.output.questions[1].answer == "x = 2 or x = 3"
    assert result.findings == []  # nothing advisory left
    assert result.usage.total_tokens > 0
    assert set(result.timings_ms) >= {"context", "draft", "validate", "repair:1", "validate:1"}

    # The repair prompt carried the finding and the computed answer.
    repair_prompt = provider.calls[1].messages[-1].content
    assert "q2" in repair_prompt and "answer should be x = 2 or x = 3" in repair_prompt

    stages = [e.stage for e in events.events]
    assert stages == [
        "context",
        "context",
        "draft",
        "draft",
        "validate",
        "repair:1",
        "repair:1",
        "done",
    ]
    percents = [e.percent for e in events.events]
    assert percents == sorted(percents) and percents[-1] == 100
    assert events.events[4].data == {"blocking": 1, "advisory": 0}
    assert events.events[-1].data == {"repairs": 1}
    exposition = metrics.exposition().decode()
    assert 'tool_latency_seconds_count{stage="repair:1",tool="example"} 1.0' in exposition


async def test_repair_loop_is_bounded_and_rejects_with_findings(db: Database) -> None:
    provider = FakeProvider().queue_json(WRONG).queue_json(WRONG).queue_json(WRONG)
    async with db.session() as session:
        with pytest.raises(ToolOutputRejectedError) as info:
            await run(
                ExampleTool(),
                REQUEST,
                session=session,
                llm=LlmService(provider),
                options=RunOptions(max_repairs=2),
            )
    assert info.value.code == "TOOL_OUTPUT_REJECTED"
    assert info.value.status_code == 422
    assert info.value.details["repairs"] == 2
    assert [f["code"] for f in info.value.details["findings"]] == ["MATHS_WRONG_ANSWER"]
    assert provider.pending == 0  # exactly 1 draft + 2 repairs were asked for
    async with db.session() as session:
        assert (
            await session.execute(select(func.count()).select_from(GenerationCache))
        ).scalar_one() == 0


async def test_validated_output_is_cached_and_reused(db: Database) -> None:
    provider = FakeProvider().queue_json(GOOD)
    llm = LlmService(provider)
    async with db.session() as session:
        first = await run(ExampleTool(), REQUEST, session=session, llm=llm)
    events = Recorder()
    async with db.session() as session:
        second = await run(
            ExampleTool(), REQUEST, session=session, llm=llm, options=RunOptions(on_event=events)
        )
    assert first.cached is False and second.cached is True
    assert second.output == first.output
    assert provider.calls and len(provider.calls) == 1  # no second model call
    assert [e.stage for e in events.events] == ["cached"]
    async with db.session() as session:
        row = (await session.execute(select(GenerationCache))).scalar_one()
        assert row.tool == "example" and row.hits == 1

    # A different request (count) is a different key.
    provider.queue_json({**GOOD, "questions": GOOD["questions"][:1]})
    async with db.session() as session:
        third = await run(
            ExampleTool(), REQUEST.model_copy(update={"count": 1}), session=session, llm=llm
        )
    assert third.cached is False
    async with db.session() as session:
        assert (
            await session.execute(select(func.count()).select_from(GenerationCache))
        ).scalar_one() == 2


async def test_duplicate_and_off_topic_drafts_are_caught(db: Database) -> None:
    duplicate = {
        **GOOD,
        "questions": [
            GOOD["questions"][0],
            {**GOOD["questions"][0], "prompt": "Work out 3/4 of 24."},
        ],
    }
    provider = FakeProvider().queue_json(duplicate).queue_json(GOOD)
    async with db.session() as session:
        result = await run(ExampleTool(), REQUEST, session=session, llm=LlmService(provider))
    assert result.repairs == 1
    assert "DUPLICATE_STEM" in provider.calls[1].messages[-1].content or "too similar" in (
        provider.calls[1].messages[-1].content
    )

    # Curriculum alignment: the topic exists but not under the claimed unit / year group.
    tool = ExampleTool()
    async with db.session() as session:
        wrong_unit = await tool.alignment(session, REQUEST.model_copy(update={"unit_id": 173}))
        not_offered = await tool.alignment(
            session, REQUEST.model_copy(update={"key_stage": "KS4", "year_group": "GCSE"})
        )
        unknown = await tool.alignment(session, REQUEST.model_copy(update={"topic_id": 999999}))
    assert [f.code for f in wrong_unit] == ["CURRICULUM_UNIT_MISMATCH"]
    assert [f.code for f in not_offered] == ["CURRICULUM_NOT_OFFERED"]
    assert [f.code for f in unknown] == ["CURRICULUM_TOPIC_UNKNOWN"]


async def test_critic_findings_drive_repair_too(db: Database) -> None:
    provider = (
        FakeProvider()
        .queue_json(GOOD)  # draft
        .queue_json(
            {
                "findings": [
                    {
                        "item_ref": "q1",
                        "severity": "blocking",
                        "code": "INACCURATE",
                        "message": "off",
                    }
                ]
            }
        )
        .queue_json(GOOD)  # repair
        .queue_json({"findings": []})  # critic again
    )
    async with db.session() as session:
        result = await run(
            ExampleTool(use_critic=True), REQUEST, session=session, llm=LlmService(provider)
        )
    assert result.repairs == 1
    assert [c.purpose for c in provider.calls] == ["generate", "validate", "generate", "validate"]
