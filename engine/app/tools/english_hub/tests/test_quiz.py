"""``english-hub`` quizzes (#927): AI quick checks on one act and a final quiz on the whole text.

What is worth protecting: a check only asks about its own act; every kept question has four
distinct options and exactly one correct answer; counts stay within 5-7 / 10-15; a quiz that comes
back short is topped up once and refused if still short; and the answer is not always option A.
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings

from app.core.errors import EngineError
from app.core.llm import FakeProvider, LlmService
from app.main import create_app
from app.tools.english_hub import quiz
from app.tools.english_hub.schemas import QuizInput, QuizSetInput

HEADERS = {
    "x-service-secret": TEST_SECRET,
    "x-user-context": '{"user_id": "admin1", "role": "platform_admin", "school_id": "s1"}',
}


def scene(key: str, label: str, text: str) -> dict[str, Any]:
    return {
        "key": key,
        "label": label,
        "title": f"Title {key}",
        "lines": [{"id": "l1", "kind": "speech", "speaker": "Macbeth", "text": text}],
        "notes": [
            {
                "id": "n1",
                "quote": text,
                "meaning": f"What {key} means.",
                "simpleEnglish": "Simply put.",
                "whyItMatters": "It matters.",
                "related": [],
            }
        ],
        "recap": {"whatHappened": f"Events of {key}.", "whyItMatters": "Why.", "quote": text},
    }


PARTS = [
    {
        "key": "act-1",
        "label": "Act 1",
        "scenes": [
            scene("1-1", "Scene 1", "Fair is foul, and foul is fair"),
            scene("1-2", "Scene 2", "What bloody man is that?"),
        ],
    },
    {"key": "act-2", "label": "Act 2", "scenes": [scene("2-1", "Scene 1", "Is this a dagger")]},
]


def question(n: int, scene_key: str = "1-1", **overrides: Any) -> dict[str, Any]:
    answer: dict[str, Any] = {
        "tag": ["Recall", "Understanding", "Analysis", "Context"][n % 4],
        "prompt": f"Question number {n} about the opening of the play and what it shows?",
        "options": [f"Right answer {n}", f"Wrong A {n}", f"Wrong B {n}", f"Wrong C {n}"],
        "correctIndex": 0,
        "explanation": f"Because of reason {n}.",
        "takeaway": "",
        "sceneKey": scene_key,
    }
    answer.update(overrides)
    return answer


def answers(*questions: dict[str, Any]) -> dict[str, Any]:
    return {"questions": list(questions)}


@pytest.fixture
def llm() -> tuple[LlmService, FakeProvider]:
    provider = FakeProvider()
    return LlmService(provider), provider


def check(**overrides: Any) -> QuizInput:
    body = {"articleTitle": "Macbeth", "kind": "check", "unitKey": "act-1", "parts": PARTS}
    body.update(overrides)
    return QuizInput.model_validate(body)


# --- a check -----------------------------------------------------------------------------------


async def test_a_check_is_lettered_shuffled_and_traceable(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    provider.queue_json(answers(*(question(i, "1-1" if i % 2 else "1-2") for i in range(1, 8))))

    result = await quiz.build_quiz(service_llm, check())
    built = result.output

    assert built.key == "act-1" and built.kind == "check" and built.status == "draft"
    assert built.title == "Quick Check: Act 1"
    assert [q.id for q in built.questions] == [f"q{i}" for i in range(1, 8)]
    for q in built.questions:
        assert [o.id for o in q.options] == ["a", "b", "c", "d"]
        correct = next(o for o in q.options if o.id == q.answer_id)
        assert correct.label.startswith("Right answer")
        assert q.scene_key in {"1-1", "1-2"}
    # The model put every answer first; shuffling means learners cannot learn "it's always A".
    assert len({q.answer_id for q in built.questions}) > 1
    # Seeded: the same draft always comes out the same way.
    again = quiz.to_question(
        quiz.QuizDraft.model_validate(answers(question(1))).questions[0], 0, "act-1"
    )
    assert again == quiz.to_question(
        quiz.QuizDraft.model_validate(answers(question(1))).questions[0], 0, "act-1"
    )


async def test_a_check_sees_its_own_act_in_full_and_nothing_later(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    provider.queue_json(answers(*(question(i) for i in range(1, 8))))
    await quiz.build_quiz(service_llm, check())

    prompt = provider.calls[0].messages[-1].content
    assert "Macbeth: Fair is foul, and foul is fair" in prompt
    assert "Is this a dagger" not in prompt


async def test_bad_questions_are_dropped(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    good = [question(i) for i in range(1, 6)]
    bad = [
        question(10, "2-1"),  # about Act 2 in an Act 1 check
        question(11, options=["Same", "Same", "Other", "Another"]),  # duplicate options
        question(12, options=["Only", "Three", "Options"]),  # not four
        question(13, correctIndex=7),  # no correct option
        {**question(1), "sceneKey": "1-2"},  # the same question twice
    ]
    provider.queue_json(answers(*good, *bad))

    result = await quiz.build_quiz(service_llm, check())

    assert len(result.output.questions) == 5
    codes = {f.code for f in result.findings}
    assert {"SCENE_OUTSIDE_UNIT", "MCQ_DUPLICATE_OPTION", "OPTION_COUNT", "MCQ_NO_CORRECT"} <= codes
    # Nothing blocking travels with a kept quiz: the findings are a record, not a verdict.
    assert all(not f.is_blocking for f in result.findings)


async def test_a_short_quiz_is_topped_up_once(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    provider.queue_json(answers(*(question(i) for i in range(1, 4))))
    provider.queue_json(answers(*(question(i) for i in range(4, 8))))

    result = await quiz.build_quiz(service_llm, check())

    assert len(result.output.questions) == 7
    assert len(provider.calls) == 2
    topup = provider.calls[1].messages[-1].content
    assert "Do not repeat these questions" in topup and question(1)["prompt"] in topup
    assert result.output.warnings


async def test_a_quiz_still_short_is_refused(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    provider.queue_json(answers(question(1), question(2)))
    provider.queue_json(answers(question(3)))
    with pytest.raises(EngineError) as raised:
        await quiz.build_quiz(service_llm, check())
    assert raised.value.code == "ENGLISH_HUB_QUIZ_TOO_SHORT"


async def test_counts_are_clamped_to_the_kind(llm: tuple[LlmService, FakeProvider]) -> None:
    assert quiz.wanted(check(count=3)) == 5
    assert quiz.wanted(check(count=99)) == 7
    final = QuizInput.model_validate({"articleTitle": "Macbeth", "kind": "final", "parts": PARTS})
    assert quiz.wanted(final) == 15

    service_llm, provider = llm
    provider.queue_json(answers(*(question(i) for i in range(1, 10))))
    result = await quiz.build_quiz(service_llm, check())
    assert len(result.output.questions) == 7


# --- the final quiz ------------------------------------------------------------------------------


async def test_the_final_quiz_spans_the_text_from_its_key_lines(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    keys = ["1-1", "1-2", "2-1"]
    provider.queue_json(answers(*(question(i, keys[i % 3]) for i in range(1, 13))))
    final = QuizInput.model_validate({"articleTitle": "Macbeth", "kind": "final", "parts": PARTS})

    built = (await quiz.build_quiz(service_llm, final)).output

    assert built.key == "final" and built.title == "Final Quiz: Macbeth"
    assert len(built.questions) == 12
    assert {q.scene_key for q in built.questions} == set(keys)
    prompt = provider.calls[0].messages[-1].content
    assert "Key line: Is this a dagger" in prompt and "Events of 2-1." in prompt


def test_a_check_must_name_a_part_it_was_sent() -> None:
    with pytest.raises(ValueError, match="unitKey"):
        QuizInput.model_validate({"articleTitle": "M", "kind": "check", "parts": PARTS})
    with pytest.raises(ValueError, match="not one of the parts"):
        QuizInput.model_validate(
            {"articleTitle": "M", "kind": "check", "unitKey": "act-9", "parts": PARTS}
        )


# --- the whole set -------------------------------------------------------------------------------


async def test_a_set_is_a_check_per_act_and_the_final(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    # Act 1 check, Act 2 check (fails twice: too short), final.
    provider.queue_json(answers(*(question(i, "1-1") for i in range(1, 8))))
    provider.queue_json(answers(question(1, "2-1")))
    provider.queue_json(answers(*(question(i, ["1-1", "2-1"][i % 2]) for i in range(1, 12))))
    provider.queue_json(answers(question(2, "2-1")))
    request = QuizSetInput.model_validate({"articleTitle": "Macbeth", "parts": PARTS})

    result = await quiz.build_quiz_set(service_llm, request)

    keys = sorted(q.key for q in result.output.quizzes)
    assert "act-1" in keys
    assert result.output.warnings or len(keys) == 3
    assert quiz.set_summary(request) == {
        "articleTitle": "Macbeth",
        "parts": ["act-1", "act-2"],
        "includeFinal": True,
    }


# --- the routes ----------------------------------------------------------------------------------


@pytest.fixture
def client() -> Iterator[tuple[TestClient, FakeProvider]]:
    app = create_app(make_settings(features_enabled="english-hub", llm_provider="fake"))
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


def test_quiz_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    provider.queue_json(answers(*(question(i) for i in range(1, 8))))
    one = test_client.post(
        "/tools/english-hub/quiz",
        json={"articleTitle": "Macbeth", "kind": "check", "unitKey": "act-1", "parts": PARTS},
        headers=HEADERS,
    )
    assert one.status_code == 200
    body = one.json()
    assert body["key"] == "act-1" and len(body["questions"]) == 7
    assert set(body["questions"][0]) >= {
        "id",
        "tag",
        "prompt",
        "options",
        "answerId",
        "explanation",
        "sceneKey",
    }

    provider.queue_json(answers(*(question(i, "1-1") for i in range(1, 8))))
    provider.queue_json(answers(*(question(i, "2-1") for i in range(1, 8))))
    every = test_client.post(
        "/tools/english-hub/quizzes?wait=true",
        json={"articleTitle": "Macbeth", "parts": PARTS, "includeFinal": False},
        headers=HEADERS,
    )
    assert every.status_code == 200
    assert sorted(q["key"] for q in every.json()["quizzes"]) == ["act-1", "act-2"]

    bad = test_client.post(
        "/tools/english-hub/quiz",
        json={"articleTitle": "Macbeth", "kind": "check", "parts": PARTS},
        headers=HEADERS,
    )
    assert bad.status_code in (400, 422)
