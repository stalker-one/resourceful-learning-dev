"""``english-hub`` imports that leave nothing out (#1001): an item the pieces left nearly empty is
read again from its own section, different items are never joined, and the Overview keeps all of
its historical context."""

from __future__ import annotations

import pytest

from app.core.llm import FakeProvider, LlmService
from app.tools.english_hub import section_import
from app.tools.english_hub.document import Block


@pytest.fixture
def llm() -> tuple[LlmService, FakeProvider]:
    provider = FakeProvider()
    return LlmService(provider), provider


STUDY = "A long study. " * 120  # well over RICH_TEMPLATE_CHARS
TEMPLATE = {
    "characters": [
        {
            "key": "macbeth",
            "name": "Macbeth",
            "role": "",
            "overview": {"whoIs": STUDY},
            "imageUrl": "",
        }
    ]
}


def _characters_text() -> str:
    lines = ["# Characters", "Main characters: Macbeth, Lady Macbeth."]
    for name in ("Macbeth", "Lady Macbeth"):
        lines.append(f"## {name}")
        lines.extend(f"{name} point {i} " + "z" * 60 for i in range(4))
    return "\n".join(lines)


def test_items_with_different_keys_are_not_joined_on_a_shared_label() -> None:
    first = {"acts": [{"key": "act-1", "label": "Act", "summary": "One."}]}
    second = {"acts": [{"key": "act-2", "label": "Act", "summary": "Two."}]}
    merged = section_import.merge(section_import.merge({}, first), second)
    assert [a["key"] for a in merged["acts"]] == ["act-1", "act-2"]


def test_the_overview_keeps_the_historical_context_from_every_part() -> None:
    joined = section_import.JOINED_FIELDS["overview"]
    first = {"context": {"heading": "Historical context", "body": "King James I feared witches."}}
    second = {"context": {"heading": "", "body": "The Gunpowder Plot of 1605 was fresh."}}
    again = {"context": {"body": "King James I feared witches."}}
    merged = section_import.merge({}, first, joined=joined)
    merged = section_import.merge(merged, second, joined=joined)
    merged = section_import.merge(merged, again, joined=joined)
    assert merged["context"]["body"] == (
        "King James I feared witches.\n\nThe Gunpowder Plot of 1605 was fresh."
    )
    # Other pages still keep the fullest text only.
    plain = section_import.merge(section_import.merge({}, first), second)
    assert plain["context"]["body"] == "The Gunpowder Plot of 1605 was fresh."


def test_an_item_section_is_found_under_its_own_heading_not_a_longer_name() -> None:
    blocks = [
        Block(1, "Characters"),
        Block(2, "Macbeth"),
        Block(0, "About Macbeth."),
        Block(2, "Lady Macbeth"),
        Block(3, "Her journey"),
        Block(0, "About Lady Macbeth."),
        Block(2, "Banquo"),
        Block(0, "About Banquo."),
    ]
    lady = section_import.blocks_about(blocks, "Lady Macbeth", ["Macbeth", "Banquo"])
    assert [b.text for b in lady] == ["Lady Macbeth", "Her journey", "About Lady Macbeth."]
    macbeth = section_import.blocks_about(blocks, "Macbeth", ["Lady Macbeth", "Banquo"])
    assert [b.text for b in macbeth] == ["Macbeth", "About Macbeth."]


async def test_a_character_left_with_only_a_name_is_read_again_from_its_own_section(
    llm: tuple[LlmService, FakeProvider], monkeypatch: pytest.MonkeyPatch
) -> None:
    service_llm, provider = llm
    monkeypatch.setattr(section_import, "PIECE_CHARS", 100_000)
    # The one piece fills Macbeth but only names Lady Macbeth...
    provider.queue_json(
        {
            "characters": [
                {"key": "macbeth", "name": "Macbeth", "overview": {"whoIs": STUDY}},
                {"key": "lady-macbeth", "name": "Lady Macbeth"},
            ]
        }
    )
    # ...so her own section is read again, on its own.
    provider.queue_json(
        {
            "characters": [
                {"key": "lady-macbeth", "name": "Lady Macbeth", "overview": {"whoIs": STUDY}}
            ]
        }
    )
    request = section_import.SectionImportInput.model_validate(
        {
            "articleTitle": "Macbeth",
            "sectionKey": "characters",
            "template": TEMPLATE,
            "text": _characters_text(),
        }
    )
    result = await section_import.import_section(service_llm, request)

    lady = result.output.data["characters"][1]
    assert lady["key"] == "lady-macbeth" and lady["overview"]["whoIs"] == STUDY
    assert len(provider.calls) == 2
    focus = provider.calls[1].messages[-1].content
    assert "FOCUS" in focus and "Lady Macbeth point 0" in focus
    # Only her section is sent: Macbeth's own points are not.
    assert "Macbeth point 0" not in focus.replace("Lady Macbeth point 0", "")
    assert not any("very little content" in w for w in result.output.warnings)


async def test_an_item_still_empty_after_the_second_read_is_reported(
    llm: tuple[LlmService, FakeProvider], monkeypatch: pytest.MonkeyPatch
) -> None:
    service_llm, provider = llm
    monkeypatch.setattr(section_import, "PIECE_CHARS", 100_000)
    provider.queue_json(
        {
            "characters": [
                {"key": "macbeth", "name": "Macbeth", "overview": {"whoIs": STUDY}},
                {"key": "lady-macbeth", "name": "Lady Macbeth"},
            ]
        }
    )
    provider.queue_json({"characters": []})
    request = section_import.SectionImportInput.model_validate(
        {
            "articleTitle": "Macbeth",
            "sectionKey": "characters",
            "template": TEMPLATE,
            "text": _characters_text(),
        }
    )
    result = await section_import.import_section(service_llm, request)
    assert any(w.startswith("Lady Macbeth has very little content") for w in result.output.warnings)


FULL_TEMPLATE = {
    "characters": [
        {
            "key": "macbeth",
            "name": "Macbeth",
            "role": "The tragic hero",
            "tagline": "From warrior to tyrant.",
            "overview": {"whoIs": STUDY},
            "journey": {"intro": "Across the acts.", "stages": [{"summary": "Brave."}]},
            "imageUrl": "",
        }
    ]
}


async def test_a_character_missing_its_main_parts_is_read_again_for_them(
    llm: tuple[LlmService, FakeProvider], monkeypatch: pytest.MonkeyPatch
) -> None:
    """Lady Macbeth (#1015): a full journey, but no overview, role or tagline."""
    service_llm, provider = llm
    monkeypatch.setattr(section_import, "PIECE_CHARS", 100_000)
    journey = {"intro": "Her journey. " * 40, "stages": [{"summary": "She plots."}]}
    provider.queue_json(
        {
            "characters": [
                {
                    "key": "macbeth",
                    "name": "Macbeth",
                    "role": "Hero",
                    "tagline": "Falls.",
                    "overview": {"whoIs": STUDY},
                    "journey": journey,
                },
                {"key": "lady-macbeth", "name": "Lady Macbeth", "journey": journey},
            ]
        }
    )
    provider.queue_json(
        {
            "characters": [
                {
                    "key": "lady-macbeth",
                    "name": "Lady Macbeth",
                    "role": "The driving force",
                    "tagline": "Ambition, then guilt.",
                    "overview": {"whoIs": "Macbeth's wife, who urges the murder."},
                }
            ]
        }
    )
    request = section_import.SectionImportInput.model_validate(
        {
            "articleTitle": "Macbeth",
            "sectionKey": "characters",
            "template": FULL_TEMPLATE,
            "text": _characters_text(),
        }
    )
    result = await section_import.import_section(service_llm, request)

    lady = result.output.data["characters"][1]
    assert lady["role"] == "The driving force"
    assert lady["overview"]["whoIs"] == "Macbeth's wife, who urges the murder."
    # What came through the first time is kept.
    assert lady["journey"]["intro"] == journey["intro"]
    # Only she was read again, and told which parts to fill.
    assert len(provider.calls) == 2
    focus = provider.calls[1].messages[-1].content
    assert "`role`, `tagline`, `overview`" in focus
    assert not result.output.warnings


def test_one_missing_part_alone_is_not_read_again() -> None:
    data = {
        "characters": [
            {
                "key": "macbeth",
                "name": "Macbeth",
                "role": "Hero",
                "tagline": "",
                "overview": {"whoIs": STUDY},
                "journey": {"intro": "x" * 400},
            }
        ]
    }
    assert section_import.thin_items(data, FULL_TEMPLATE) == []


def test_a_theme_missing_only_its_exam_focus_is_read_again() -> None:
    """#1134: the Exam Focus tab stayed empty because one missing part was never re-read."""
    template = {
        "themes": [
            {
                "key": "ambition",
                "title": "Ambition",
                "overview": {"intro": STUDY},
                "exam": {"question": "How is ambition presented?", "tips": ["x" * 400]},
            }
        ]
    }
    data = {
        "themes": [
            {
                "key": "love",
                "title": "Love",
                "overview": {"intro": STUDY},
                "exam": {"question": "", "tips": []},
            }
        ]
    }
    assert section_import.thin_items(data, template) == [("themes", 0, "Love", ["exam"])]
