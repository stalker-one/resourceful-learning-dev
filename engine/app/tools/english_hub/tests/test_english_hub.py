"""``english-hub`` (#924): a set text imported into parts / scenes / lines with drafted notes.

What is worth protecting: the parser keeps every line, in order, with its words unchanged; the
model's notes are checked against the lines they claim to be about; a scene the model fails on
loses its notes and nothing else; and the whole thing is a draft.
"""

from __future__ import annotations

import base64
import io
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings

from app.core.errors import EngineError
from app.core.llm import FakeProvider, LlmService
from app.core.pipeline import PipelineEvent
from app.main import create_app
from app.tools.english_hub import service
from app.tools.english_hub.parse import number_of, parse, parse_novel, parse_play, speaker_name
from app.tools.english_hub.schemas import ImportInput, SceneDraft

HEADERS = {
    "x-service-secret": TEST_SECRET,
    "x-user-context": '{"user_id": "admin1", "role": "platform_admin", "school_id": "s1"}',
}

#: The Project Gutenberg layout: speaker on its own line, directions in [_…_] or _…_.
GUTENBERG = """\
The Tragedy of Macbeth

by William Shakespeare

Dramatis Personæ

DUNCAN, King of Scotland.
MACBETH, a General in the King's Army.

ACT I

SCENE I. An open Place.

 Thunder and Lightning. Enter three Witches.

FIRST WITCH.
When shall we three meet again?
In thunder, lightning, or in rain?

SECOND WITCH.
When the hurlyburly\u2019s done,
When the battle\u2019s lost and won.

THIRD WITCH.
That will be ere the set of sun.

ALL.
Fair is foul, and foul is fair:
Hover through the fog and filthy air.

 [_Exeunt._]

SCENE II. A Camp near Forres.

 _Alarum within. Enter King Duncan, Malcolm, Donalbain, Lennox, meeting a bleeding Captain._

DUNCAN.
What bloody man is that? He can report,
As seemeth by his plight, of the revolt
The newest state.

ACT II

SCENE I. Inverness. Court within the Castle.

MACBETH.
Is this a dagger which I see before me,
The handle toward my hand? Come, let me clutch thee.
[_Aside._]
I have thee not, and yet I see thee still.
"""

#: Another common layout: the speaker starts the line.
INLINE = """\
ACT 1, SCENE 1
ACT I. SCENE I. A desert place.
Thunder and lightning. Enter three Witches
FIRST WITCH. When shall we three meet again
In thunder, lightning, or in rain?
Second Witch: When the hurlyburly's done,
"""

CAROL = """\
A CHRISTMAS CAROL

STAVE ONE.
MARLEY'S GHOST

Marley was dead: to begin with. There is no doubt
whatever about that.

The register of his burial was signed by the clergyman,
the clerk, the undertaker, and the chief mourner.

STAVE TWO.

When Scrooge awoke, it was so dark.
"""


# --- parsing -------------------------------------------------------------------------------------


def test_numbers_and_speaker_names() -> None:
    assert [number_of(x) for x in ["IV", "XIV", "12", "ONE", "Five", "nope"]] == [
        4,
        14,
        12,
        1,
        5,
        None,
    ]
    assert speaker_name("FIRST WITCH.") == "First Witch"
    assert speaker_name("LADY MACBETH") == "Lady Macbeth"


def test_a_gutenberg_play_becomes_acts_scenes_and_lines() -> None:
    parsed = parse_play(GUTENBERG)

    assert [p.key for p in parsed.parts] == ["act-1", "act-2"]
    assert [s.key for s in parsed.parts[0].scenes] == ["1-1", "1-2"]
    first = parsed.parts[0].scenes[0]
    assert first.label == "Scene 1"
    assert first.location == "An open Place."
    # Title page and cast list are front matter, not the play.
    assert parsed.skipped_front_matter == 5

    lines = [(line.kind, line.speaker, line.text) for line in first.lines]
    assert lines[0] == ("direction", None, "Thunder and Lightning. Enter three Witches.")
    assert lines[1] == ("speech", "First Witch", "When shall we three meet again?")
    # Later lines of a speech leave the speaker out.
    assert lines[2] == ("speech", None, "In thunder, lightning, or in rain?")
    assert lines[3] == ("speech", "Second Witch", "When the hurlyburly\u2019s done,")
    assert lines[-2] == ("speech", None, "Hover through the fog and filthy air.")
    # Wrapping markup goes; the direction's words stay.
    assert lines[-1] == ("direction", None, "Exeunt.")
    assert [line.id for line in first.lines] == [f"l{i}" for i in range(1, len(first.lines) + 1)]


def test_a_direction_inside_a_speech_names_the_speaker_again() -> None:
    dagger = parse_play(GUTENBERG).parts[1].scenes[0]
    assert [(line.kind, line.speaker) for line in dagger.lines] == [
        ("speech", "Macbeth"),
        ("speech", None),
        ("direction", None),
        ("speech", "Macbeth"),
    ]


def test_inline_and_colon_speakers_and_a_combined_heading() -> None:
    parsed = parse_play(INLINE)
    scene = parsed.scenes[0]
    assert scene.key == "1-1"
    assert scene.location == "A desert place."
    assert [(line.kind, line.speaker, line.text) for line in scene.lines] == [
        ("direction", None, "Thunder and lightning. Enter three Witches"),
        ("speech", "First Witch", "When shall we three meet again"),
        ("speech", None, "In thunder, lightning, or in rain?"),
        ("speech", "Second Witch", "When the hurlyburly's done,"),
    ]


def test_every_line_after_the_first_heading_survives_in_order() -> None:
    parsed = parse_play(GUTENBERG)
    body = GUTENBERG.split("ACT I", 1)[1]
    words = [
        w
        for raw in body.splitlines()
        if raw.strip()
        and not raw.strip().startswith(("ACT", "SCENE"))
        and not raw.strip().rstrip(".").isupper()
        for w in raw.replace("[_", "").replace("_]", "").strip("_ ").split()
    ]
    parsed_words = [w for s in parsed.scenes for line in s.lines for w in line.text.split()]
    assert parsed_words == words


def test_a_novel_is_chapters_of_paragraphs() -> None:
    parsed = parse_novel(CAROL)
    assert [p.label for p in parsed.parts] == ["Part 1"]
    staves = parsed.parts[0].scenes
    assert [s.label for s in staves] == ["Stave 1", "Stave 2"]
    # Hard-wrapped lines are joined back into their paragraph.
    assert [line.text for line in staves[0].lines] == [
        "MARLEY'S GHOST",
        "Marley was dead: to begin with. There is no doubt whatever about that.",
        "The register of his burial was signed by the clergyman, the clerk, the undertaker, "
        "and the chief mourner.",
    ]
    assert {line.kind for s in staves for line in s.lines} == {"paragraph"}
    assert parsed.skipped_front_matter == 1


def test_a_play_with_no_headings_is_read_as_chapters() -> None:
    parsed = parse(CAROL, "play")
    assert parsed.parts and parsed.warnings[0].startswith("No ACT or SCENE headings")


# --- the model's notes ---------------------------------------------------------------------------


def scene_answer(**overrides: Any) -> dict[str, Any]:
    answer: dict[str, Any] = {
        "title": "The Witches Meet",
        "notes": [
            {
                "lineId": "l4",
                "quote": "When the hurlyburly's done,",
                "meaning": "When the fighting is over.",
                "simpleEnglish": "After the battle.",
                "whyItMatters": "It sets up a world of conflict.",
                "analysis": "Onomatopoeia makes war sound like a game.",
                "related": [{"kind": "theme", "label": "Themes: Violence"}],
            },
            {
                "lineId": "l7",
                "quote": "Fair is foul",
                "meaning": "Good and bad are confused.",
                "simpleEnglish": "Nothing is what it seems.",
                "whyItMatters": "Appearance versus reality runs through the play.",
                "related": [{"kind": "context", "label": "Context: Witchcraft"}],
            },
        ],
        "recap": {
            "whatHappened": "Three witches plan to meet Macbeth.",
            "whyItMatters": "It opens the play in chaos.",
            "quote": "Fair is foul, and foul is fair",
        },
    }
    answer.update(overrides)
    return answer


def witches_scene() -> Any:
    return parse_play(GUTENBERG).scenes[0]


def test_notes_attach_to_their_lines_and_link_to_real_sections() -> None:
    scene = witches_scene()
    findings = service.apply_draft(scene, SceneDraft.model_validate(scene_answer()))

    assert findings == []
    assert scene.title == "The Witches Meet"
    assert [n.id for n in scene.notes] == ["n1", "n2"]
    by_id = {line.id: line for line in scene.lines}
    assert by_id["l4"].note_id == "n1" and by_id["l7"].note_id == "n2"
    assert scene.notes[0].related[0].section_key == "themes"
    assert scene.notes[1].related[0].section_key == "context"
    assert scene.recap is not None and scene.recap.quote == "Fair is foul, and foul is fair"


def test_a_note_on_a_missing_line_or_with_a_made_up_quote_is_not_trusted() -> None:
    scene = witches_scene()
    answer = scene_answer()
    answer["notes"][0]["lineId"] = "l99"
    answer["notes"][1]["quote"] = "Something the witches never said"
    answer["recap"]["quote"] = "Double, double toil and trouble"
    codes = {f.code for f in service.apply_draft(scene, SceneDraft.model_validate(answer))}

    assert codes == {"NOTE_UNKNOWN_LINE", "NOTE_QUOTE_NOT_IN_LINE", "RECAP_QUOTE_NOT_IN_SCENE"}
    # The surviving note quotes its line's own words; the recap borrows a quote we can vouch for.
    assert [n.quote for n in scene.notes] == ["Fair is foul, and foul is fair:"]
    assert scene.recap is not None and scene.recap.quote == "Fair is foul, and foul is fair:"


# --- the import -----------------------------------------------------------------------------------


@pytest.fixture
def llm() -> tuple[LlmService, FakeProvider]:
    provider = FakeProvider()
    return LlmService(provider), provider


async def test_an_import_annotates_every_scene_and_reports_progress(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    for _ in range(3):
        provider.queue_json(scene_answer(notes=[]))
    events: list[PipelineEvent] = []

    async def sink(event: PipelineEvent) -> None:
        events.append(event)

    request = ImportInput(article_title="Macbeth", kind="play", text=GUTENBERG)
    result = await service.import_text(service_llm, request, sink)

    output = result.output
    assert output.status == "draft"
    assert output.stats.model_dump() == {
        "parts": 2, "scenes": 3, "lines": 17, "notes": 0, "skipped_front_matter": 5,
    }  # fmt: skip
    assert all(s.recap is not None for p in output.parts for s in p.scenes)
    assert events[0].stage == "context" and events[-1].percent == 100
    assert any("3 of 3" in (e.message or "") for e in events)
    assert result.prompt_version == service.PROMPT_VERSION


async def test_a_scene_the_model_fails_on_keeps_its_lines(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    provider.queue_json(scene_answer())
    provider.queue_error(RuntimeError("provider down"))
    provider.queue_json(scene_answer(notes=[]))
    request = ImportInput(article_title="Macbeth", kind="play", text=GUTENBERG)

    output = (await service.import_text(service_llm, request)).output

    assert output.stats.lines == 17
    assert any("notes could not be written" in w for w in output.warnings)


async def test_a_structure_preview_makes_no_model_calls() -> None:
    request = ImportInput(article_title="Macbeth", text=GUTENBERG, with_notes=False)
    output = (await service.import_text(None, request)).output
    assert output.stats.notes == 0 and output.stats.scenes == 3


async def test_text_with_no_structure_is_refused() -> None:
    request = ImportInput(article_title="Notes", text="just a shopping list", with_notes=False)
    with pytest.raises(EngineError) as raised:
        await service.import_text(None, request)
    assert raised.value.code == "ENGLISH_HUB_NO_TEXT"


def test_a_word_document_is_read() -> None:
    from docx import Document

    document = Document()
    for paragraph in [
        "ACT I",
        "SCENE I. A heath.",
        "MACBETH.",
        "So foul and fair a day I have not seen.",
    ]:
        document.add_paragraph(paragraph)
    blob = io.BytesIO()
    document.save(blob)
    request = ImportInput.model_validate(
        {
            "articleTitle": "Macbeth",
            "document": {
                "filename": "macbeth.docx",
                "contentBase64": base64.b64encode(blob.getvalue()).decode(),
            },
        }
    )
    assert "So foul and fair" in service.source_text(request)


def test_a_document_that_is_not_one_is_refused() -> None:
    request = ImportInput.model_validate(
        {"articleTitle": "Macbeth", "document": {"filename": "x.exe", "contentBase64": "aGVsbG8="}}
    )
    with pytest.raises(EngineError) as raised:
        service.source_text(request)
    assert raised.value.code == "ENGLISH_HUB_UNSUPPORTED_DOCUMENT"


def test_exactly_one_source_is_required() -> None:
    with pytest.raises(ValueError):
        ImportInput(article_title="Macbeth")
    with pytest.raises(ValueError):
        ImportInput.model_validate(
            {
                "articleTitle": "M",
                "text": "x",
                "document": {"filename": "a.pdf", "contentBase64": "x"},
            }
        )


def test_the_job_row_never_stores_the_document() -> None:
    request = ImportInput.model_validate(
        {"articleTitle": "Macbeth", "document": {"filename": "m.pdf", "contentBase64": "QUJD"}}
    )
    assert service.summary_of(request) == {
        "articleTitle": "Macbeth", "kind": "play", "withNotes": True, "source": "m.pdf",
    }  # fmt: skip


# --- the routes ----------------------------------------------------------------------------------


@pytest.fixture
def client() -> Iterator[tuple[TestClient, FakeProvider]]:
    app = create_app(make_settings(features_enabled="english-hub", llm_provider="fake"))
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


def test_routes_parse_and_import(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    assert (
        test_client.get("/tools/english-hub/info", headers=HEADERS).json()["tool"] == "english-hub"
    )

    preview = test_client.post(
        "/tools/english-hub/parse",
        json={"articleTitle": "Macbeth", "text": GUTENBERG},
        headers=HEADERS,
    )
    assert preview.status_code == 200
    body = preview.json()
    assert body["status"] == "draft"
    assert body["parts"][0]["scenes"][0]["lines"][1] == {
        "id": "l2", "kind": "speech", "speaker": "First Witch",
        "text": "When shall we three meet again?", "noteId": None,
    }  # fmt: skip

    for _ in range(3):
        provider.queue_json(scene_answer())
    full = test_client.post(
        "/tools/english-hub/import?wait=true",
        json={"articleTitle": "Macbeth", "text": GUTENBERG},
        headers=HEADERS,
    )
    assert full.status_code == 200
    first = full.json()["parts"][0]["scenes"][0]
    assert first["title"] == "The Witches Meet"
    assert first["notes"][0]["related"][0] == {
        "kind": "theme", "label": "Themes: Violence", "sectionKey": "themes",
    }  # fmt: skip


def test_a_request_with_two_sources_is_a_422_not_a_crash(
    client: tuple[TestClient, FakeProvider],
) -> None:
    test_client, _ = client
    res = test_client.post(
        "/tools/english-hub/parse",
        json={
            "articleTitle": "Macbeth",
            "text": GUTENBERG,
            "document": {"filename": "m.pdf", "contentBase64": "QUJD"},
        },
        headers=HEADERS,
    )
    assert res.status_code == 422
    assert "exactly one" in res.text


def test_import_needs_a_user(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, _ = client
    res = test_client.post(
        "/tools/english-hub/parse",
        json={"articleTitle": "Macbeth", "text": GUTENBERG},
        headers={"x-service-secret": TEST_SECRET},
    )
    assert res.status_code in (400, 401, 403)


@pytest.mark.parametrize("flags", ["", "worksheet-builder"])
def test_the_tool_mounts_without_being_listed(flags: str) -> None:
    # The English Hub is a shipped page: production need not list it in FEATURES_ENABLED.
    app = create_app(make_settings(features_enabled=flags, llm_provider="fake"))
    with TestClient(app) as test_client:
        res = test_client.get("/tools/english-hub/info", headers=HEADERS)
    assert res.status_code == 200
