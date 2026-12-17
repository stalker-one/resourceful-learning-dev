"""``lesson-studio``: the class-notes organiser keeps only what the teacher said, and the routes."""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings

from app.core.llm import FakeProvider, LlmService
from app.main import create_app
from app.tools.lesson_studio import service
from app.tools.lesson_studio.schemas import OrganiseClassInput, OrganisedClass

HEADERS = {
    "x-service-secret": TEST_SECRET,
    "x-user-context": '{"user_id": "t1", "role": "teacher", "school_id": "s1"}',
}

NOTES = (
    "mixed ability class most are working at expected level. three pupils EAL "
    "A7 and B2 need sentence starters. we covered fractions and equivalent fractions last term "
    "C4 finds reading hard"
)
OPTIONS = ["EAL", "SEND", "Dyslexia", "Reading support"]


def suggestion(**values: Any) -> dict[str, Any]:
    base = {"field": "need", "value": "EAL", "detail": "", "pupilCodes": [], "quote": "EAL"}
    base.update(values)
    return base


def organise(suggestions: list[dict[str, Any]], notes: str = NOTES) -> OrganisedClass:
    llm = LlmService(FakeProvider().queue_json({"suggestions": suggestions}))
    payload = OrganiseClassInput(notes=notes, need_options=OPTIONS)
    return asyncio.run(service.organise_class(llm, payload))


def test_keeps_what_the_notes_say() -> None:
    result = organise(
        [
            suggestion(field="attainment", value="mixed", quote="mixed ability class"),
            suggestion(field="need", value="eal", quote="three pupils EAL"),
            suggestion(field="prior-learning", value="Fractions", quote="we covered fractions"),
            suggestion(
                field="support-group",
                value="EAL",
                detail="Sentence starters",
                pupilCodes=["A7", "B2"],
                quote="A7 and B2 need sentence starters",
            ),
            suggestion(
                field="pupil",
                value="C4",
                detail="Finds reading hard",
                quote="C4 finds reading hard",
            ),
        ]
    )
    fields = [(item.field, item.value) for item in result.suggestions]
    assert fields == [
        ("attainment", "mixed"),
        ("need", "EAL"),
        ("prior-learning", "Fractions"),
        ("support-group", "EAL"),
        ("pupil", "C4"),
    ]
    assert result.suggestions[3].pupil_codes == ["A7", "B2"]


def test_drops_anything_invented() -> None:
    result = organise(
        [
            # A diagnosis the teacher never gave: its "quote" is not in the notes.
            suggestion(field="need", value="Dyslexia", quote="C4 is dyslexic"),
            # A need that is not one of the page's chips.
            suggestion(field="need", value="ADHD", quote="three pupils EAL"),
            # An attainment band that does not exist.
            suggestion(field="attainment", value="low", quote="mixed ability class"),
            # A pupil code that is not in the notes, and a name.
            suggestion(field="pupil", value="Z9", quote="C4 finds reading hard"),
            suggestion(field="pupil", value="Jane Smith", quote="C4 finds reading hard"),
            # A code smuggled into a real group.
            suggestion(
                field="support-group",
                value="EAL",
                pupilCodes=["A7", "Q1"],
                quote="need sentence starters",
            ),
        ]
    )
    assert [(item.field, item.value) for item in result.suggestions] == [("support-group", "EAL")]
    assert result.suggestions[0].pupil_codes == ["A7"]


def test_quotes_survive_dictation_punctuation_and_duplicates_collapse() -> None:
    result = organise(
        [
            suggestion(
                field="prior-learning",
                value="Fractions",
                quote="We covered fractions, and equivalent fractions",
            ),
            suggestion(field="prior-learning", value="fractions", quote="covered fractions"),
        ]
    )
    assert len(result.suggestions) == 1


@pytest.fixture
def client() -> Iterator[tuple[TestClient, FakeProvider]]:
    app = create_app(make_settings(features_enabled="lesson-studio", llm_provider="fake"))
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


def test_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    assert test_client.get("/tools/lesson-studio/info", headers=HEADERS).json() == {
        "tool": "lesson-studio",
        "version": "0.1.0",
    }
    provider.queue_json({"suggestions": [suggestion(quote="three pupils EAL")]})
    response = test_client.post(
        "/tools/lesson-studio/organise-class",
        headers=HEADERS,
        json={"notes": NOTES, "needOptions": OPTIONS},
    )
    assert response.status_code == 200
    assert response.json()["suggestions"][0]["value"] == "EAL"
    assert (
        test_client.post(
            "/tools/lesson-studio/organise-class", headers=HEADERS, json={"notes": ""}
        ).status_code
        == 422
    )
    assert (
        test_client.post("/tools/lesson-studio/organise-class", json={"notes": NOTES}).status_code
        == 401
    )


def test_response_schema_has_no_bounds_gemini_would_refuse() -> None:
    text = str(OrganisedClass.model_json_schema())
    for bound in ("maxLength", "maxItems", "minLength", "minItems"):
        assert bound not in text


def test_clips_what_the_schema_cannot_bound() -> None:
    long_detail = "x" * 500
    result = organise(
        [
            suggestion(
                field="support-group",
                value="EAL",
                detail=long_detail,
                pupilCodes=["A7", "A7", "B2"],
                quote="three pupils EAL",
            )
        ]
        + [suggestion(field="pupil", value="A7", quote="A7 and B2")] * 3
    )
    group = result.suggestions[0]
    assert len(group.detail) == 300
    assert group.pupil_codes == ["A7", "B2"]
    assert len(result.suggestions) == 2
