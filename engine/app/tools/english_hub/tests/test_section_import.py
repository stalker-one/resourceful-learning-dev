"""``english-hub`` section import (#961), and scene keys that never collide."""

from __future__ import annotations

import json
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings

from app.core.errors import EngineError
from app.core.llm import FakeProvider, LlmService
from app.main import create_app
from app.tools.english_hub import section_import
from app.tools.english_hub.parse import parse_play

HEADERS = {
    "x-service-secret": TEST_SECRET,
    "x-user-context": '{"user_id": "admin1", "role": "platform_admin", "school_id": "s1"}',
}

TEMPLATE = {
    "characters": [{"key": "macbeth", "name": "Macbeth", "role": "Tragic hero", "imageUrl": ""}],
    "tip": "",
}


def test_scene_numbers_that_restart_get_unique_keys() -> None:
    # The second act heading is in a form the parser does not know, so scene numbers restart.
    text = "ACT I\nSCENE I.\nMACBETH.\nOne.\nACT THE SECOND\nSCENE I.\nMACBETH.\nTwo.\n"
    keys = [s.key for s in parse_play(text).scenes]
    assert len(keys) == len(set(keys)) == 2


def request(**overrides: object) -> section_import.SectionImportInput:
    body: dict[str, object] = {
        "articleTitle": "An Inspector Calls",
        "sectionKey": "characters",
        "template": TEMPLATE,
        "text": "Inspector Goole: a mysterious visitor.",
    }
    body.update(overrides)
    return section_import.SectionImportInput.model_validate(body)


@pytest.fixture
def llm() -> tuple[LlmService, FakeProvider]:
    provider = FakeProvider()
    return LlmService(provider), provider


async def test_a_document_becomes_the_page_in_the_template_shape(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    reply = {
        "characters": [
            {"key": "inspector-goole", "name": "Inspector Goole", "role": "Visitor", "imageUrl": ""}
        ]
    }
    provider.queue_text("```json\n" + json.dumps(reply) + "\n```")

    result = await section_import.import_section(service_llm, request())

    assert result.output.data["characters"][0]["key"] == "inspector-goole"
    # A template key the reply left out is filled, not dropped.
    assert result.output.data["tip"] == ""
    prompt = provider.calls[0].messages[-1].content
    assert "TEMPLATE:" in prompt and "Inspector Goole" in prompt and "kebab-case" in prompt


async def test_a_novel_is_told_to_use_its_own_divisions(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    provider.queue_text(json.dumps({"characters": [], "tip": ""}))
    await section_import.import_section(service_llm, request(kind="novel"))
    prompt = provider.calls[0].messages[-1].content
    assert "This text is a novel" in prompt and "Stave 1" in prompt

    provider.queue_text(json.dumps({"characters": [], "tip": ""}))
    await section_import.import_section(service_llm, request())
    assert "This text is a novel" not in provider.calls[1].messages[-1].content


async def test_a_reply_that_is_not_json_gets_one_repair(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    provider.queue_text("Here you go: not json at all")
    provider.queue_text(json.dumps({"characters": [], "tip": "Learn them"}))
    result = await section_import.import_section(service_llm, request())
    assert result.output.data["tip"] == "Learn them"
    assert "No `characters` were found in the document" in result.output.warnings


async def test_two_bad_replies_are_refused(llm: tuple[LlmService, FakeProvider]) -> None:
    service_llm, provider = llm
    provider.queue_text("nope")
    provider.queue_text("still nope")
    with pytest.raises(EngineError) as raised:
        await section_import.import_section(service_llm, request())
    assert raised.value.code == "ENGLISH_HUB_SECTION_UNREADABLE"


@pytest.fixture
def client() -> Iterator[tuple[TestClient, FakeProvider]]:
    app = create_app(make_settings(llm_provider="fake"))
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


def test_the_route(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    provider.queue_text(json.dumps({"characters": [], "tip": "x"}))
    res = test_client.post(
        "/tools/english-hub/section-import?wait=true",
        json={
            "articleTitle": "Macbeth",
            "sectionKey": "characters",
            "template": TEMPLATE,
            "text": "x",
        },
        headers=HEADERS,
    )
    assert res.status_code == 200
    assert res.json() == {
        "sectionKey": "characters",
        "status": "draft",
        "data": {"characters": [], "tip": "x"},
        "warnings": ["No `characters` were found in the document"],
    }
    bad = test_client.post(
        "/tools/english-hub/section-import?wait=true",
        json={"articleTitle": "Macbeth", "sectionKey": "nope", "template": {}, "text": "x"},
        headers=HEADERS,
    )
    assert bad.status_code == 422
