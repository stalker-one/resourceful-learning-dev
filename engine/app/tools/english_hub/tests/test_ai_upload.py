"""``english-hub`` "Upload Content with AI" (#989): documents read in pieces, sections suggested,
and the full text read scene by scene out of a content-team document."""

from __future__ import annotations

import base64
import io

import pytest

from app.core.llm import FakeProvider, LlmService
from app.core.llm.errors import LLMTimeoutError
from app.tools.english_hub import detect, section_import, service
from app.tools.english_hub.document import Block, read_blocks, split
from app.tools.english_hub.reader import read_scene, scene_parts
from app.tools.english_hub.schemas import ImportInput


@pytest.fixture
def llm() -> tuple[LlmService, FakeProvider]:
    provider = FakeProvider()
    return LlmService(provider), provider


def _docx(paragraphs: list[tuple[str, str]]) -> bytes:
    from docx import Document

    document = Document()
    for style, text in paragraphs:
        if style == "table":
            table = document.add_table(rows=1, cols=2)
            left, right = text.split("|")
            table.rows[0].cells[0].text = left
            table.rows[0].cells[1].text = right
        else:
            document.add_paragraph(text, style=style)
    out = io.BytesIO()
    document.save(out)
    return out.getvalue()


# --- reading and splitting ---------------------------------------------------------------------


def test_a_word_document_keeps_its_headings_and_tables() -> None:
    blob = _docx(
        [
            ("Title", "Macbeth Themes"),
            ("Heading 1", "Ambition"),
            ("Normal", "Ambition drives the play."),
            ("table", "Act|What happens"),
        ]
    )
    blocks = read_blocks(blob, "themes.docx")
    assert [(b.level, b.text) for b in blocks] == [
        (1, "Macbeth Themes"),
        (2, "Ambition"),
        (0, "Ambition drives the play."),
        (0, "Act | What happens"),
    ]


def test_a_long_document_is_cut_at_its_headings_and_each_piece_knows_where_it_is() -> None:
    blocks = [Block(1, "Themes")]
    for name in ("Ambition", "Guilt", "Power"):
        blocks.append(Block(2, name))
        blocks.extend(Block(0, f"{name} paragraph {i} " + "x" * 80) for i in range(6))
    pieces = split(blocks, 700)
    assert len(pieces) >= 3
    assert all(p.size <= 700 for p in pieces)
    starts = [p.blocks[0] for p in pieces]
    # Each theme starts a piece of its own, under the document's title.
    assert Block(2, "Guilt") in starts and Block(2, "Power") in starts
    guilt = next(p for p in pieces if p.blocks[0] == Block(2, "Guilt"))
    assert guilt.under == ["Themes"]
    # Nothing is lost or repeated.
    assert [b for p in pieces for b in p.blocks] == blocks


def test_small_neighbours_are_put_back_together() -> None:
    blocks = [Block(2, "A"), Block(0, "a"), Block(2, "B"), Block(0, "b")]
    assert len(split(blocks, 10_000)) == 1


# --- merging the pieces' answers ---------------------------------------------------------------


def test_the_same_thing_from_two_pieces_becomes_one() -> None:
    first = {"themes": [{"key": "ambition", "title": "Ambition", "summary": "Short."}]}
    second = {
        "themes": [
            {"key": "ambition", "title": "Ambition", "summary": "A much fuller summary of it."},
            {"key": "guilt", "title": "Guilt", "summary": "Guilt."},
        ]
    }
    merged = section_import.merge(section_import.merge({}, first), second)
    assert [t["key"] for t in merged["themes"]] == ["ambition", "guilt"]
    assert merged["themes"][0]["summary"] == "A much fuller summary of it."


def test_items_match_on_their_name_when_keys_differ() -> None:
    first = {"quotations": [{"key": "fair-is-foul", "text": "Fair is foul, and foul is fair"}]}
    second = {
        "quotations": [{"key": "fair-foul", "text": "Fair is foul, and foul is fair", "why": "W"}]
    }
    merged = section_import.merge(section_import.merge({}, first), second)
    assert len(merged["quotations"]) == 1
    assert merged["quotations"][0]["why"] == "W"


def test_question_ids_that_repeat_across_pieces_are_renumbered() -> None:
    data = {"quiz": {"questions": [{"id": "q1", "prompt": "A?"}, {"id": "q1", "prompt": "B?"}]}}
    fixed = section_import._renumber_ids(data)
    assert [q["id"] for q in fixed["quiz"]["questions"]] == ["q1", "q2"]


# --- the section import ------------------------------------------------------------------------

TEMPLATE = {"themes": [{"key": "ambition", "title": "Ambition", "summary": "", "imageUrl": ""}]}


def _themes_text() -> str:
    parts = ["# Themes"]
    for name in ("Ambition", "Guilt"):
        parts.append(f"## {name}")
        parts.extend(f"{name} line {i} " + "y" * 60 for i in range(5))
    return "\n".join(parts)


async def test_a_document_is_read_in_pieces_and_joined(
    llm: tuple[LlmService, FakeProvider], monkeypatch: pytest.MonkeyPatch
) -> None:
    service_llm, provider = llm
    monkeypatch.setattr(section_import, "PIECE_CHARS", 500)
    provider.queue_json({"themes": [{"key": "ambition", "title": "Ambition", "summary": "Drive."}]})
    provider.queue_json({"themes": [{"key": "guilt", "title": "Guilt", "summary": "Weight."}]})
    request = section_import.SectionImportInput.model_validate(
        {
            "articleTitle": "Macbeth",
            "sectionKey": "themes",
            "template": TEMPLATE,
            "text": _themes_text(),
        }
    )
    events: list[int] = []

    async def sink(event: object) -> None:
        events.append(event.percent)  # type: ignore[attr-defined]

    result = await section_import.import_section(service_llm, request, sink)

    assert {t["key"] for t in result.output.data["themes"]} == {"ambition", "guilt"}
    assert len(provider.calls) == 2
    # Copying work: no thinking, and a JSON reply.
    assert provider.calls[0].options.thinking_budget == 0
    assert provider.calls[0].options.json_reply is True
    prompt = provider.calls[0].messages[-1].content
    assert "part 1 of 2" in prompt and "Its headings" in prompt
    # Progress after each piece, ending at 100.
    assert events[-1] == 100 and len(events) >= 4


async def test_a_piece_that_times_out_is_halved_and_a_lost_one_is_reported(
    llm: tuple[LlmService, FakeProvider], monkeypatch: pytest.MonkeyPatch
) -> None:
    service_llm, provider = llm
    monkeypatch.setattr(section_import, "PIECE_CHARS", 100_000)
    monkeypatch.setattr(section_import, "MIN_SPLIT_CHARS", 10)
    text = "# Themes\n## Ambition\nAmbition text.\n## Guilt\nGuilt text."
    provider.queue_error(LLMTimeoutError("slow"))
    provider.queue_json({"themes": [{"key": "ambition", "title": "Ambition"}]})
    provider.queue_error(LLMTimeoutError("slow"))
    provider.queue_error(LLMTimeoutError("slow"))
    provider.queue_error(LLMTimeoutError("slow"))
    request = section_import.SectionImportInput.model_validate(
        {"articleTitle": "Macbeth", "sectionKey": "themes", "template": TEMPLATE, "text": text}
    )
    result = await section_import.import_section(service_llm, request)
    assert [t["key"] for t in result.output.data["themes"]] == ["ambition"]
    assert any("could not be read" in w for w in result.output.warnings)


# --- which section ------------------------------------------------------------------------------


def test_keywords_suggest_a_section_from_the_name_and_headings() -> None:
    headings = [Block(1, "MACBETH ESSAY STUDIO"), Block(2, "Essay Questions Library")]
    found = detect.by_keywords("Macbeth_Essay_Studio_Draft.docx", headings)
    assert found.section_key == "essay-plans"
    assert found.source == "keywords"
    assert detect.by_keywords("notes.docx", [Block(1, "Untitled")]).confidence < 0.5


async def test_the_model_suggests_a_section_and_keywords_cover_a_failure(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    request = detect.DetectInput.model_validate(
        {"articleTitle": "Macbeth", "text": "# Macbeth — Key Quotations\n## MAC-Q001 | Witches"}
    )
    provider.queue_json(
        {"section_key": "quotations", "confidence": 0.95, "reason": "A quote bank."}
    )
    found = await detect.detect(service_llm, request)
    assert (found.section_key, found.source) == ("quotations", "model")

    provider.queue_error(LLMTimeoutError("slow"))
    provider.queue_error(LLMTimeoutError("slow"))
    fallback = await detect.detect(service_llm, request)
    assert (fallback.section_key, fallback.source) == ("quotations", "keywords")


# --- the full text out of a content-team document ----------------------------------------------

READER_DOC = """\
# MACBETH
## How to use this document
Each scene has notes, a quiz and the original text.
## ACT 1 · SCENE 1 — The Witches Meet
Section ID: MAC-A1-S1 | Status: REVIEW REQUIRED
### B. Scene summary & student recap
What happens: Three witches agree to meet Macbeth.
### ORIGINAL TEXT — separate locked-source layer
Thunder and lightning. Enter three WITCHES
FIRST WITCH   When shall we three meet again?    In thunder, lightning, or in rain?
SECOND WITCH   When the hurly-burly's done,   When the battle's lost and won.
## ACT 1 · SCENE 2 — A Hero on the Battlefield
### ORIGINAL TEXT — separate locked-source layer
DUNCAN   What bloody man is that?
"""


def test_scene_headings_cut_a_content_document_into_scenes() -> None:
    parts = scene_parts(read_blocks(READER_DOC.encode(), "pasted.txt"), "play")
    assert [(p.key, p.title) for p in parts] == [
        ("1-1", "The Witches Meet"),
        ("1-2", "A Hero on the Battlefield"),
    ]
    # A bare script (no headings) is left to the parser.
    assert scene_parts(read_blocks(b"ACT I\nSCENE I.\nMACBETH.\nHi.", "pasted.txt"), "play") == []


async def test_a_scene_is_read_and_every_line_is_checked_against_the_document(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    part = scene_parts(read_blocks(READER_DOC.encode(), "pasted.txt"), "play")[0]
    provider.queue_json(
        {
            "title": "The Witches Meet",
            "lines": [
                {
                    "kind": "direction",
                    "speaker": "",
                    "text": "Thunder and lightning. Enter three WITCHES",
                },
                {
                    "kind": "speech",
                    "speaker": "FIRST WITCH",
                    "text": "When shall we three meet again?",
                },
                {"kind": "speech", "speaker": "", "text": "In thunder, lightning, or in rain?"},
                {
                    "kind": "speech",
                    "speaker": "SECOND WITCH",
                    "text": "When the hurly-burly's done,",
                },
                {"kind": "speech", "speaker": "", "text": "A line the model made up."},
            ],
            # The model names the wrong line; the quote says which line it is really on.
            "notes": [
                {
                    "line": 2,
                    "quote": "hurly-burly",
                    "meaning": "The noise of battle.",
                    "why_it_matters": "Chaos.",
                }
            ],
            "recap": {
                "what_happened": "Three witches agree to meet Macbeth.",
                "why_it_matters": "It sets the mood.",
                "quote": "When shall we three meet again?",
            },
        }
    )
    result = await read_scene(service_llm, "Macbeth", part)
    scene = result.scene
    assert [line.text for line in scene.lines][-1] == "When the hurly-burly's done,"
    assert len(scene.lines) == 4
    assert any("not found word for word" in w for w in result.warnings)
    assert scene.lines[1].speaker == "First Witch"
    noted = [line for line in scene.lines if line.note_id]
    assert [line.text for line in noted] == ["When the hurly-burly's done,"]
    assert scene.recap is not None and scene.recap.quote == "When shall we three meet again?"


async def test_the_full_text_import_reads_a_content_document_scene_by_scene(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    for line in ("When shall we three meet again?", "What bloody man is that?"):
        provider.queue_json(
            {
                "title": "T",
                "lines": [{"kind": "speech", "speaker": "X", "text": line}],
                "notes": [],
                "recap": {"what_happened": "", "why_it_matters": "", "quote": ""},
            }
        )
    blob = _docx(
        [
            ("Heading 1", "ACT 1 · SCENE 1 — The Witches Meet"),
            ("Normal", "What happens: they meet."),
            ("Normal", "FIRST WITCH   When shall we three meet again?"),
            ("Heading 1", "ACT 1 · SCENE 2 — A Hero"),
            ("Normal", "DUNCAN   What bloody man is that?"),
        ]
    )
    request = ImportInput.model_validate(
        {
            "articleTitle": "Macbeth",
            "kind": "play",
            "document": {
                "filename": "reader.docx",
                "contentBase64": base64.b64encode(blob).decode(),
            },
        }
    )
    result = await service.import_text(service_llm, request)
    output = result.output
    assert [p.key for p in output.parts] == ["act-1"]
    assert [s.key for s in output.parts[0].scenes] == ["1-1", "1-2"]
    assert output.stats.lines == 2


async def test_a_document_with_scene_headings_but_no_text_says_so(
    llm: tuple[LlmService, FakeProvider],
) -> None:
    service_llm, provider = llm
    for _ in range(2):
        provider.queue_json({"title": "", "lines": [], "notes": [], "recap": {"what_happened": ""}})
    text = "## Act 1, Scene 1 — The Witches Gather\nQuick understanding: they meet.\n" * 1
    text += "## Act 1, Scene 2 — A Hero Rewarded\nQuick understanding: praise.\n"
    request = ImportInput.model_validate({"articleTitle": "Macbeth", "text": text})
    with pytest.raises(service.ImportNoTextError) as raised:
        await service.import_text(service_llm, request)
    assert "Act by Act" in str(raised.value)
