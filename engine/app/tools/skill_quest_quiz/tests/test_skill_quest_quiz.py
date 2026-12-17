"""``skill-quest-quiz``: what a question must pass before a learner is marked against it, what
the prompt is told, and the one route — no database, because the tool keeps nothing."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings

from app.core.llm import FakeProvider, LlmService
from app.main import create_app
from app.tools.skill_quest_quiz import prompts, service
from app.tools.skill_quest_quiz.schemas import QuizInput, QuizQuestion

HEADERS = {"x-service-secret": TEST_SECRET}
USER = {"x-user-context": '{"user_id": "u1", "role": "student", "school_id": "s1"}'}

LABELS = {
    "keyStage": "KS3",
    "yearGroup": "Year 8",
    "subject": "Science",
    "unit": "Cells and organisation",
    "topic": "Specialised cells",
}


def question(**overrides: Any) -> dict[str, Any]:
    base = {
        "id": "q1",
        "type": "mcq",
        "stem": "Which part of a red blood cell is missing so it can carry more oxygen?",
        "options": ["The nucleus", "The cell membrane", "The cytoplasm", "The ribosomes"],
        "correctIndex": 0,
        "answer": "The nucleus",
        "marks": 1,
        "difficulty": "foundation",
        "explanation": "Losing the nucleus leaves more room for haemoglobin.",
    }
    base.update(overrides)
    return base


def batch(count: int, **overrides: Any) -> dict[str, Any]:
    return {
        "questions": [
            question(
                id=f"q{i}",
                stem=f"Which feature helps a specialised cell numbered {i} do its job?",
                **overrides,
            )
            for i in range(1, count + 1)
        ]
    }


# --- validation ---------------------------------------------------------------------------------


def test_a_question_must_be_markable() -> None:
    questions = [
        QuizQuestion.model_validate(question(id="ok")),
        QuizQuestion.model_validate(question(id="three-options", options=["a", "b", "c"])),
        QuizQuestion.model_validate(
            question(id="same-twice", options=["The nucleus", "the nucleus", "b", "c"])
        ),
        QuizQuestion.model_validate(question(id="off-the-end", correctIndex=9)),
        # The two ways of saying which option is right disagree, so neither can be trusted.
        QuizQuestion.model_validate(question(id="disagrees", correctIndex=1)),
        QuizQuestion.model_validate(question(id="unexplained", explanation="   ")),
    ]
    findings = service.validate(questions, key_stage="KS3", is_maths=False)
    codes = {(f.item_ref, f.code) for f in findings}

    assert ("three-options", "WRONG_OPTION_COUNT") in codes
    assert ("same-twice", "DUPLICATE_OPTIONS") in codes
    assert ("off-the-end", "MISSING_CORRECT_INDEX") in codes
    assert ("disagrees", "ANSWER_MISMATCH") in codes
    assert ("unexplained", "MISSING_EXPLANATION") in codes

    # Only the broken ones go; a batch is a bag of questions, not an all-or-nothing render.
    assert [q.id for q in service.keep_valid(questions, findings)] == ["ok"]


def test_a_good_batch_passes_every_check() -> None:
    questions = [QuizQuestion.model_validate(q) for q in batch(6)["questions"]]
    assert service.validate(questions, key_stage="KS3", is_maths=False) == []


def test_wrong_arithmetic_blocks_a_maths_question() -> None:
    sums = QuizQuestion.model_validate(
        question(
            id="sums",
            stem="What is three quarters of 24?",
            options=["18", "16", "12", "20"],
            correctIndex=0,
            answer="18",
            expression="3/4*24",
        )
    )
    assert service.validate([sums], key_stage="KS3", is_maths=True) == []

    wrong = sums.model_copy(update={"answer": "16", "correct_index": 1})
    findings = service.validate([wrong], key_stage="KS3", is_maths=True)
    assert any(f.code == "MATHS_WRONG_ANSWER" and f.is_blocking for f in findings)


# --- the prompt ---------------------------------------------------------------------------------


def test_the_prompt_carries_the_whole_curriculum_position() -> None:
    text = prompts.quiz_prompt(
        count=8,
        topic="Specialised cells",
        unit="Cells and organisation",
        subject="Science",
        key_stage="KS3",
        year_group="Year 8",
        band="mixed",
        avoid=["Which feature helps a red blood cell?"],
    )
    for fragment in ("8 multiple-choice", "KS3", "Year 8", "Science", "Cells and organisation"):
        assert fragment in text
    assert "Specialised cells" in text
    # A top-up must not write what the pool already holds.
    assert "Which feature helps a red blood cell?" in text


def test_the_stage_note_falls_back_rather_than_failing() -> None:
    assert prompts.stage_note("KS1") == prompts.STAGE_NOTES["KS1"]
    assert prompts.stage_note("gcse") == prompts.STAGE_NOTES["KS4"]
    assert prompts.stage_note("A Level") == prompts.STAGE_NOTES["KS5"]
    assert prompts.stage_note("nonsense") == prompts.STAGE_NOTES["KS3"]


# --- generation ---------------------------------------------------------------------------------


@pytest.mark.anyio
async def test_a_batch_of_nothing_usable_is_an_error_not_an_empty_quiz() -> None:
    # Half a quiz is worse than none: the learner is marked against whatever survived.
    llm = LlmService(FakeProvider().queue_json(batch(4, options=["a", "b"])))
    with pytest.raises(service.QuizEmptyBatchError):
        await service.build_batch(llm, QuizInput.model_validate({"labels": LABELS, "count": 4}))


@pytest.mark.anyio
async def test_ids_are_rewritten_so_batches_can_be_pooled_together() -> None:
    llm = LlmService(FakeProvider().queue_json(batch(5)))
    first = await service.build_batch(llm, QuizInput.model_validate({"labels": LABELS, "count": 5}))

    llm = LlmService(FakeProvider().queue_json(batch(5)))
    second = await service.build_batch(
        llm, QuizInput.model_validate({"labels": LABELS, "count": 5})
    )

    ids = {q.id for q in first.questions} | {q.id for q in second.questions}
    # The model numbers from q1 every time, so two batches would collide in the server's pool.
    assert len(ids) == 10
    assert all(not q.id.startswith("q") for q in first.questions)
    assert first.kept == 5
    assert first.requested == 5


# --- the route ----------------------------------------------------------------------------------


@pytest.fixture
def client() -> Iterator[tuple[TestClient, FakeProvider]]:
    settings = make_settings(features_enabled="skill-quest-quiz", llm_provider="fake")
    app = create_app(settings)
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


def test_generate_route(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    assert test_client.get("/tools/skill-quest-quiz/info", headers=HEADERS).json() == {
        "tool": "skill-quest-quiz",
        "version": "0.1.0",
    }

    provider.queue_json(batch(8))
    res = test_client.post(
        "/tools/skill-quest-quiz/generate",
        json={"labels": LABELS, "count": 8},
        headers={**HEADERS, **USER},
    )
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["kept"] == 8
    assert payload["promptVersion"] == service.PROMPT_VERSION
    first = payload["questions"][0]
    # The answers come back on purpose: the server keeps them and strips them for the browser.
    assert first["correctIndex"] == 0
    assert first["explanation"]
    assert len(first["options"]) == 4


def test_the_tool_needs_a_service_secret(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, _ = client
    res = test_client.post(
        "/tools/skill-quest-quiz/generate", json={"labels": LABELS, "count": 4}, headers=USER
    )
    assert res.status_code == 401
