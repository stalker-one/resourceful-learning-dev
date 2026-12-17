"""The Learning Assistant's reply (#1254): it may only pick what the server found."""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings

from app.core.llm import FakeProvider, LlmService
from app.main import create_app
from app.tools.learning_assistant import service
from app.tools.learning_assistant.schemas import ReplyInput

HEADERS = {
    "x-service-secret": TEST_SECRET,
    "x-user-context": '{"user_id": "guest", "role": "student", "school_id": "default"}',
}

PHOTOSYNTHESIS = {
    "id": "topic:abc",
    "kind": "topic",
    "title": "Photosynthesis",
    "subject": "Biology",
    "yearGroup": "Year 7",
}


def request(**over: object) -> ReplyInput:
    body: dict[str, object] = {
        "message": "im in year 8 learning about fotosynthesis",
        "yearGroup": "Year 8",
        "candidates": [PHOTOSYNTHESIS],
    }
    body.update(over)
    return ReplyInput.model_validate(body)


@pytest.fixture
def llm() -> tuple[LlmService, FakeProvider]:
    provider = FakeProvider()
    return LlmService(provider), provider


async def test_keeps_only_candidates_and_plain_text(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    provider.queue_json(
        {
            "reply": "**Found it!** It's in Year 7 - see https://example.com 🌱",
            "picks": ["topic:abc", "topic:invented", "topic:abc"],
            "searchTerms": ["photosynthesis"],
            "offerRequest": True,
            "suggestions": ["Past papers", "", "A game", "Revision tool", "More"],
        }
    )
    out = await service.reply(service_llm, request())
    assert out.picks == ["topic:abc"]
    assert out.search_terms == []  # a pick means no second search
    # Kept with a pick: "not on RL yet, but this is close" shows both (#1256).
    assert out.offer_request is True
    assert "http" not in out.reply and "*" not in out.reply
    assert out.reply.startswith("Found it!")
    assert out.suggestions == ["Past papers", "A game", "Revision tool"]
    prompt = provider.calls[-1].messages[-1].content
    assert "topic:abc" in prompt and "Year 8" in prompt


@pytest.mark.parametrize(
    ("learner", "topic", "fit"),
    [
        ("Year 8", "Year 7", "an earlier year: a recap of something they may have met before"),
        ("Year 8", "Year 10", "a later year: a look ahead"),
        ("year 8", "Year 8", "their own year"),
        (None, "Year 7", None),
        ("Year 8", "GCSE", None),
    ],
)
def test_year_fit(learner: str | None, topic: str, fit: str | None) -> None:
    assert service.year_fit(learner, topic) == fit


async def test_tells_the_model_which_way_the_year_differs(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    provider.queue_json({"reply": "Here it is.", "picks": ["topic:abc"]})
    await service.reply(service_llm, request())
    prompt = provider.calls[-1].messages[-1].content
    assert '"yearFit": "an earlier year' in prompt
    assert provider.calls[-1].options.tags["prompt"] == "learning-assistant.reply@6"


async def test_asks_to_search_again_on_round_one_only(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    answer = {"reply": "Let me look again.", "picks": [], "searchTerms": ["photosynthesis"]}
    provider.queue_json(answer)
    first = await service.reply(service_llm, request(candidates=[]))
    assert first.search_terms == ["photosynthesis"]

    provider.queue_json({**answer, "offerRequest": True, "followUp": "Which subject is it?"})
    second = await service.reply(service_llm, request(candidates=[], round=2))
    assert second.search_terms == []
    assert second.offer_request is True
    assert second.follow_up == "Which subject is it?"


async def test_signed_in_role_picks_the_persona(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    provider.queue_json({"reply": "Hello.", "picks": []})
    await service.reply(service_llm, request(role="parent", style="older"))
    system = provider.calls[-1].messages[0].content
    assert "parent or carer" in system
    assert "KS3 and KS4 students" not in system
    assert "Talk to a parent or carer" in provider.calls[-1].messages[-1].content

    provider.queue_json({"reply": "Hello.", "picks": []})
    await service.reply(service_llm, request(role="teacher"))
    assert "colleague" in provider.calls[-1].messages[0].content
    assert "Talk to a teacher" in provider.calls[-1].messages[-1].content

    provider.queue_json({"reply": "Hello.", "picks": []})
    await service.reply(service_llm, request(role="school_admin"))
    assert "school leader" in provider.calls[-1].messages[0].content


async def test_drops_a_subject_the_site_does_not_teach(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    provider.queue_json(
        {
            "reply": (
                "Macbeth is on the English Hub. "
                "We are currently focusing on maths, science and computing."
            ),
            "picks": [],
            "suggestions": ["Computing", "Past papers"],
        }
    )
    out = await service.reply(service_llm, request(message="macbeth", candidates=[PHOTOSYNTHESIS]))
    assert "computing" not in out.reply.lower()
    assert out.reply.startswith("Macbeth is on the English Hub.")
    assert out.suggestions == ["Past papers"]


async def test_young_style_steps_and_menu(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    provider.queue_json(
        {
            "reply": "Ooh, great question! 🎉",
            "picks": [],
            "steps": [
                "Find **Act 1, Scene 3**",
                "",
                "Read the witches' chant",
                "Spot Macbeth",
                "?",
            ],
            "tip": "It's a short, repeated chant.",
            "showMenu": True,
        }
    )
    out = await service.reply(service_llm, request(style="young", candidates=[]))
    assert out.steps == ["Find Act 1, Scene 3", "Read the witches' chant", "Spot Macbeth"]
    assert out.tip == "It's a short, repeated chant."
    assert out.show_menu is True
    assert "STYLE young" in provider.calls[-1].messages[-1].content
    assert "children aged 5-11" in provider.calls[-1].messages[0].content

    provider.queue_json({"reply": "Got you 👌", "picks": ["topic:abc"], "showMenu": True})
    picked = await service.reply(service_llm, request(style="older"))
    assert picked.show_menu is False  # a found card is the answer, not the menu
    assert "STYLE older" in provider.calls[-1].messages[-1].content
    assert "KS3 and KS4 students" in provider.calls[-1].messages[0].content


@pytest.fixture
def client() -> Iterator[tuple[TestClient, FakeProvider]]:
    app = create_app(make_settings(features_enabled="learning-assistant", llm_provider="fake"))
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


def test_route(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    provider.queue_json({"reply": "Found it!", "picks": ["topic:abc"]})
    res = test_client.post(
        "/tools/learning-assistant/reply",
        headers=HEADERS,
        json={"message": "photosynthesis", "candidates": [PHOTOSYNTHESIS]},
    )
    assert res.status_code == 200
    assert res.json() == {
        "reply": "Found it!",
        "picks": ["topic:abc"],
        "searchTerms": [],
        "followUp": None,
        "offerRequest": False,
        "suggestions": [],
        "steps": [],
        "tip": None,
        "showMenu": False,
    }
