"""``test-me``: what a pool question must pass, how pools warm up and are sampled in PostgreSQL,
weakness mode, the answer counters, and the routes — on a migrated database with the fake hub
mirror (``-m db``)."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from tests.conftest import TEST_SECRET, make_settings
from tests.hub_fake import FakeHub

from app.core.auth import UserContext
from app.core.db import Database
from app.core.llm import FakeProvider, LlmService
from app.hub.client import HubClient
from app.hub.sync import CurriculumSync
from app.main import create_app
from app.tools.test_me import service
from app.tools.test_me.models import TestMeQuestionRow, pool_size, sample_questions
from app.tools.test_me.schemas import TestMeInput, TestMeQuestion

FIXTURES = Path(__file__).parent / "fixtures" / "llm"
HEADERS = {"x-service-secret": TEST_SECRET}
USER = {"x-user-context": '{"user_id": "u1", "role": "student", "school_id": "s1"}'}
WEAK_USER = {
    "x-user-context": '{"user_id": "u2", "role": "student", "school_id": "s1", '
    '"weak_topic_ids": [1001, 827]}'
}

# The fake hub tree: KS3 Year 7 Maths → UNIT 1 → "1. Place value in large numbers".
TOPIC = {"keyStage": "KS3", "yearGroup": "Year 7", "subjectId": 9, "unitId": 300, "topicId": 1001}


def question(**overrides: Any) -> dict[str, Any]:
    base = {
        "id": "q1",
        "type": "short",
        "stem": "What is the value of the 4 in 5,247,301?",
        "answer": "40,000",
        "expression": "4*10000",
        "marks": 1,
        "difficulty": "foundation",
        "explanation": "The 4 sits in the ten-thousands column.",
        "topicRef": 1001,
    }
    base.update(overrides)
    return base


def batch(count: int, **overrides: Any) -> dict[str, Any]:
    return {
        "questions": [
            question(
                id=f"q{i}",
                stem=f"What is the value of the {i} in 5,24{i},301?",
                answer=f"{i}0,000",
                expression=f"{i}*10000",
                **overrides,
            )
            for i in range(1, count + 1)
        ]
    }


def golden() -> dict[str, Any]:
    return json.loads((FIXTURES / "pool_place_value.json").read_text(encoding="utf-8"))["value"]


# --- validation ---------------------------------------------------------------------------------


def test_pool_questions_must_explain_themselves_and_be_answerable() -> None:
    questions = [
        TestMeQuestion.model_validate(question(id="ok")),
        TestMeQuestion.model_validate(question(id="no-explanation", explanation="  ")),
        TestMeQuestion.model_validate(
            question(id="bad-maths", answer="50,000", expression="4*10000")
        ),
        TestMeQuestion.model_validate(
            question(
                id="mcq-no-correct",
                type="mcq",
                options=["40,000", "4,000", "400", "4"],
                correct_index=9,
                answer="40,000",
                expression=None,
            )
        ),
        TestMeQuestion.model_validate(
            question(id="pii", stem="Email amy@example.com for the answer.", expression=None)
        ),
    ]
    findings = service.validate(questions, key_stage="KS3", is_maths=True)
    codes = {(f.item_ref, f.code) for f in findings}
    assert ("no-explanation", "MISSING_EXPLANATION") in codes
    assert ("bad-maths", "MATHS_WRONG_ANSWER") in codes
    assert ("mcq-no-correct", "MCQ_NO_CORRECT") in codes
    assert ("pii", "PII_EMAIL") in codes

    kept = service.keep_valid(questions, findings)
    assert [q.id for q in kept] == ["ok"]


def test_a_recorded_pool_passes_every_check() -> None:
    questions = [TestMeQuestion.model_validate(q) for q in golden()["questions"]]
    assert len(questions) >= 10
    assert service.validate(questions, key_stage="KS3", is_maths=True) == []
    assert all(q.explanation for q in questions)


def test_weakness_mode_needs_weak_topics() -> None:
    request = TestMeInput.model_validate({"mode": "weaknesses"})
    user = UserContext(user_id="u", role="student", school_id="s")
    with pytest.raises(service.TestMeNoTopicsError):
        service.topics_for(request, user)

    weak = user.model_copy(update={"weak_topic_ids": [1001, 827, 431, 99]})
    # `(scope, id)` pairs since #1109 — weak spots are always topics.
    assert service.topics_for(request, weak) == [
        ("topic", 1001),
        ("topic", 827),
        ("topic", 431),
    ]  # at most three

    with pytest.raises(service.TestMeCurriculumError):
        service.topics_for(TestMeInput.model_validate({"mode": "topic"}), user)


def test_a_test_can_be_asked_for_a_whole_unit() -> None:
    """A unit is a complete answer to "what shall we test" (#1109).

    Picking one sixth of fractions to be tested on fractions was the old rule, and end-of-half
    -term revision is the normal case. The pair carries the scope because unit 42 and topic 42
    are rows in different tables — without it the two pools would serve each other's questions.
    """
    user = UserContext(user_id="u", role="student", school_id="s")

    whole_unit = TestMeInput.model_validate(
        {"mode": "topic", "curriculum": {"keyStage": "KS3", "subjectId": 13, "unitId": 225}}
    )
    assert service.topics_for(whole_unit, user) == [("unit", 225)]

    # A topic still wins when both are given: it is the narrower request.
    narrowed = TestMeInput.model_validate(
        {
            "mode": "topic",
            "curriculum": {
                "keyStage": "KS3",
                "subjectId": 13,
                "unitId": 225,
                "topicId": 1101,
            },
        }
    )
    assert service.topics_for(narrowed, user) == [("topic", 1101)]


# --- pools in PostgreSQL ------------------------------------------------------------------------


@pytest.fixture
def seeded_url(migrated_url: str) -> str:
    async def seed() -> None:
        database = Database(migrated_url)
        client = HubClient(**FakeHub().client_kwargs())
        try:
            async with database.session() as session:
                await session.execute(TestMeQuestionRow.__table__.delete())
                await session.commit()
            await CurriculumSync(client, database).run(trigger="manual")
        finally:
            await client.aclose()
            await database.dispose()

    asyncio.run(seed())
    return migrated_url


@pytest.mark.db
def test_pool_warms_once_then_samples_without_the_model(seeded_url: str) -> None:
    async def run() -> None:
        database = Database(seeded_url)
        provider = FakeProvider().queue_json(batch(12))
        llm = LlmService(provider)
        try:
            async with database.session() as session:
                request = TestMeInput.model_validate({"curriculum": TOPIC, "count": 5})

                first = await service.build_session(session, llm, request, None)
                assert len(first.questions) == 5
                assert first.pool.generated is True
                assert first.pool.topics == [1001]
                assert provider.pending == 0  # exactly one generation
                stored = await pool_size(session, 1001, "mixed", service.PROMPT_VERSION)
                assert stored == 12
                assert all(q.explanation for q in first.questions)

                # Warm pool: no model call at all, and the ids differ run to run.
                second = await service.build_session(session, llm, request, None)
                assert second.pool.generated is False
                assert len(second.questions) == 5

                seen = [q.id for q in first.questions]
                repeat = TestMeInput.model_validate(
                    {"curriculum": TOPIC, "count": 5, "excludeQuestionIds": seen}
                )
                third = await service.build_session(session, llm, repeat, None)
                assert not set(q.id for q in third.questions) & set(seen)
        finally:
            await database.dispose()

    asyncio.run(run())


@pytest.mark.db
def test_a_pool_the_learner_has_worked_through_grows(seeded_url: str) -> None:
    """A big enough pool is still topped up when this learner has seen all of it."""

    async def run() -> None:
        database = Database(seeded_url)
        provider = FakeProvider().queue_json(batch(12)).queue_json(batch(8))
        llm = LlmService(provider)
        try:
            async with database.session() as session:
                request = TestMeInput.model_validate({"curriculum": TOPIC, "count": 5})
                first = await service.build_session(session, llm, request, None)
                assert first.pool.generated is True

                everything = await sample_questions(
                    session,
                    topic_id=1001,
                    band="mixed",
                    prompt_version=service.PROMPT_VERSION,
                    count=50,
                    exclude=[],
                )
                seen = [str(item["id"]) for item in everything]

                exhausted = TestMeInput.model_validate(
                    {"curriculum": TOPIC, "count": 5, "excludeQuestionIds": seen}
                )
                second = await service.build_session(session, llm, exhausted, None)
                assert second.pool.generated is True  # the pool grew rather than repeating
                assert not set(q.id for q in second.questions) & set(seen)
                assert provider.pending == 0
        finally:
            await database.dispose()

    asyncio.run(run())


@pytest.mark.db
def test_a_thin_pool_is_topped_up_and_never_duplicates_ids(seeded_url: str) -> None:
    async def run() -> None:
        database = Database(seeded_url)
        # Two small batches: the first leaves the pool under MIN_POOL, so the next call tops up.
        provider = FakeProvider().queue_json(batch(4)).queue_json(batch(9))
        llm = LlmService(provider)
        try:
            async with database.session() as session:
                request = TestMeInput.model_validate({"curriculum": TOPIC, "count": 3})
                await service.build_session(session, llm, request, None)
                assert await pool_size(session, 1001, "mixed", service.PROMPT_VERSION) == 4

                await service.build_session(session, llm, request, None)
                size = await pool_size(session, 1001, "mixed", service.PROMPT_VERSION)
                assert size == 13
                assert provider.pending == 0

                rows = await session.execute(select(TestMeQuestionRow.question_id))
                ids = list(rows.scalars())
                assert len(ids) == len(set(ids))  # the unique index holds
        finally:
            await database.dispose()

    asyncio.run(run())


@pytest.mark.db
def test_sampling_and_counters_run_in_the_database(seeded_url: str) -> None:
    async def run() -> None:
        database = Database(seeded_url)
        llm = LlmService(FakeProvider().queue_json(batch(12)))
        try:
            async with database.session() as session:
                request = TestMeInput.model_validate({"curriculum": TOPIC, "count": 5})
                session_one = await service.build_session(session, llm, request, None)

                # Sampling is random: two draws of five from twelve are rarely identical.
                draws = {
                    tuple(
                        q["id"]
                        for q in await sample_questions(
                            session,
                            topic_id=1001,
                            band="mixed",
                            prompt_version=service.PROMPT_VERSION,
                            count=5,
                            exclude=[],
                        )
                    )
                    for _ in range(6)
                }
                assert len(draws) > 1

                # A finished session's verdicts land on the questions themselves.
                verdicts = {q.id: index % 2 == 0 for index, q in enumerate(session_one.questions)}
                await service.record_results(session, verdicts)
                rows = await session.execute(
                    select(
                        TestMeQuestionRow.question_id,
                        TestMeQuestionRow.times_served,
                        TestMeQuestionRow.times_correct,
                    ).where(TestMeQuestionRow.question_id.in_(list(verdicts)))
                )
                stats = {row[0]: (row[1], row[2]) for row in rows}
                for question_id, was_correct in verdicts.items():
                    served, correct = stats[question_id]
                    assert served == 1
                    assert correct == (1 if was_correct else 0)
        finally:
            await database.dispose()

    asyncio.run(run())


@pytest.mark.db
def test_weakness_mode_draws_from_several_topics(seeded_url: str) -> None:
    async def run() -> None:
        database = Database(seeded_url)
        provider = FakeProvider().queue_json(batch(12)).queue_json(batch(12))
        llm = LlmService(provider)
        try:
            async with database.session() as session:
                user = UserContext(
                    user_id="u", role="student", school_id="s", weak_topic_ids=[1001, 827]
                )
                request = TestMeInput.model_validate({"mode": "weaknesses", "count": 5})
                result = await service.build_session(session, llm, request, user)
                assert result.mode == "weaknesses"
                assert sorted(result.pool.topics) == [827, 1001]
                assert {q.topic_ref for q in result.questions} <= {827, 1001}
                assert len(result.questions) == 5
        finally:
            await database.dispose()

    asyncio.run(run())


# --- routes -------------------------------------------------------------------------------------


@pytest.fixture
def client(seeded_url: str) -> Iterator[tuple[TestClient, FakeProvider]]:
    settings = make_settings(
        database_url=seeded_url, features_enabled="test-me", llm_provider="fake"
    )
    app = create_app(settings)
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


@pytest.mark.db
def test_generate_mark_and_outcomes_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    assert test_client.get("/tools/test-me/info", headers=HEADERS).json() == {
        "tool": "test-me",
        "version": "0.1.0",
    }

    provider.queue_json(batch(12))
    body = {"curriculum": TOPIC, "count": 5}
    res = test_client.post("/tools/test-me/generate", json=body, headers={**HEADERS, **USER})
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["mode"] == "topic"
    assert len(payload["questions"]) == 5
    # Answers travel to the server (it marks with them) and carry their explanation.
    assert all(q["answer"] and q["explanation"] for q in payload["questions"])
    assert payload["pool"]["generated"] is True and payload["pool"]["size"] == 12

    # A second test is served from the pool with no further model call.
    again = test_client.post("/tools/test-me/generate", json=body, headers={**HEADERS, **USER})
    assert again.json()["pool"]["generated"] is False
    assert provider.pending == 0

    outcomes = {q["id"]: True for q in payload["questions"]}
    recorded = test_client.post(
        "/tools/test-me/outcomes", json={"outcomes": outcomes}, headers={**HEADERS, **USER}
    )
    assert recorded.status_code == 204

    provider.queue_json({"correct": True, "explanation": "Same meaning, different words."})
    marked = test_client.post(
        "/tools/test-me/mark",
        json={
            "questionId": "q1",
            "stem": "Name the process that releases energy from food.",
            "expected": "Respiration",
            "given": "respiration ",
            "keyStage": "KS3",
        },
        headers={**HEADERS, **USER},
    )
    assert marked.status_code == 200
    assert marked.json() == {"correct": True, "explanation": "Same meaning, different words."}

    # Auth and curriculum guards.
    assert test_client.post("/tools/test-me/generate", json=body).status_code == 401
    assert (
        test_client.post("/tools/test-me/generate", json=body, headers=HEADERS).status_code == 401
    )
    bad = test_client.post(
        "/tools/test-me/generate",
        json={"curriculum": {**TOPIC, "topicId": 999999}, "count": 5},
        headers={**HEADERS, **USER},
    )
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "TEST_ME_INVALID_CURRICULUM"


@pytest.mark.db
def test_weakness_mode_without_weak_topics_is_refused(
    client: tuple[TestClient, FakeProvider],
) -> None:
    test_client, provider = client
    res = test_client.post(
        "/tools/test-me/generate", json={"mode": "weaknesses"}, headers={**HEADERS, **USER}
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "TEST_ME_NO_TOPICS"
    assert provider.calls == []  # refused before any model call

    # With weak topics the test is drawn from both of them (one pool warmed per topic).
    provider.queue_json(batch(12)).queue_json(batch(12))
    ok = test_client.post(
        "/tools/test-me/generate",
        json={"mode": "weaknesses", "count": 4},
        headers={**HEADERS, **WEAK_USER},
    )
    assert ok.status_code == 200, ok.text
    assert sorted(ok.json()["pool"]["topics"]) == [827, 1001]
    assert len(ok.json()["questions"]) == 4


@pytest.mark.db
def test_a_whole_unit_pools_its_own_questions(seeded_url: str) -> None:
    """A test on a whole unit (#1109).

    Three things this has to get right, and the first two are the ones that bite:

    - the unit's questions pool **separately** from any topic's, because unit 42 and topic 42 are
      rows in different tables and would otherwise serve each other's questions
    - a unit question records **no** `topicRef`, since weak spots are per topic and filing one
      against a topic the learner never chose would teach the weak-spot list something untrue
    - the pool reports the scope, so a reader can tell a unit id from a topic id
    """

    async def run() -> None:
        database = Database(seeded_url)
        provider = FakeProvider().queue_json(batch(12)).queue_json(batch(12))
        llm = LlmService(provider)
        try:
            async with database.session() as session:
                whole_unit = TestMeInput.model_validate(
                    {
                        "curriculum": {
                            "keyStage": "KS3",
                            "yearGroup": "Year 7",
                            "subjectId": 9,
                            "unitId": 300,
                        },
                        "count": 5,
                    }
                )

                first = await service.build_session(session, llm, whole_unit, None)
                assert len(first.questions) == 5
                assert first.pool.generated is True
                assert first.pool.topics == [300]
                assert first.pool.scope == "unit"

                # Pooled under the unit, and invisible to the topic pool that shares the number.
                pooled = await pool_size(
                    session, 300, "mixed", service.PROMPT_VERSION, scope="unit"
                )
                assert pooled == 12
                assert await pool_size(session, 300, "mixed", service.PROMPT_VERSION) == 0

                # No weak spot is recorded against a topic the learner did not choose.
                assert all(q.topic_ref is None for q in first.questions)
                assert all(q.id.startswith("u300-") for q in first.questions)

                # Warm: the second run makes no model call.
                second = await service.build_session(session, llm, whole_unit, None)
                assert second.pool.generated is False

                # A topic in the same unit still pools on its own.
                topic_request = TestMeInput.model_validate({"curriculum": TOPIC, "count": 5})
                third = await service.build_session(session, llm, topic_request, None)
                assert third.pool.scope == "topic"
                assert third.pool.topics == [1001]
                assert all(q.topic_ref == 1001 for q in third.questions)
        finally:
            await database.dispose()

    asyncio.run(run())


def test_a_question_that_needs_a_picture_is_refused() -> None:
    """Test Me shows words and nothing else (#1122).

    There is no `visual` on the schema and nothing in the renderer to draw one, so a stem that
    sends the learner looking arrives as text alone and cannot be answered at all. The same
    shared detector guards the flashcards deck, which shipped this shape of card before the
    check reached it (#1118) — here the tool has no way to draw even if it wanted to.
    """
    looking = TestMeQuestion.model_validate(
        {
            **question(id="q1", stem="How many stars can you see?"),
            "explanation": "Count them in the picture.",
        }
    )

    findings = service.validate([looking], key_stage="KS1", is_maths=True)

    assert "MISSING_VISUAL" in {f.code for f in findings}
    assert all(f.is_blocking for f in findings if f.code == "MISSING_VISUAL")


def test_a_question_answerable_from_its_words_is_kept() -> None:
    """The check must not chase away ordinary recall, which is the whole tool."""
    fine = TestMeQuestion.model_validate(
        {
            **question(id="q2", stem="What is 7 multiplied by 8?"),
            "answer": "56",
            "explanation": "Seven eights are fifty-six.",
        }
    )

    findings = service.validate([fine], key_stage="KS2", is_maths=True)

    assert "MISSING_VISUAL" not in {f.code for f in findings}
