"""The worksheet renderer: maths typesetting and plain-text conversion, SVG figures, the HTML for
worksheet and answer sheet in both themes, the PDF cache key, the ``/html`` and ``/pdf`` routes,
and (where WeasyPrint's libraries exist, ``-m pdf``) real A4 PDFs for the golden documents."""

from __future__ import annotations

import asyncio
import copy
import io
import json
import re
import time
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from markupsafe import escape
from tests.conftest import TEST_SECRET, make_settings

from app.core.db import Database
from app.core.render import (
    PdfCache,
    content_key,
    icon,
    page_count,
    pdf_available,
    plain_to_latex,
    render_figure,
    render_maths,
    self_check,
    stars,
)
from app.main import create_app
from app.tools.worksheet_builder.models import WorksheetRow
from app.tools.worksheet_builder.render import (
    filename,
    pdf_key,
    render_html,
    render_html_and_count,
    render_pdf,
    theme_for,
)
from app.tools.worksheet_builder.samples import sample_document, sample_key_stages

FIXTURES = Path(__file__).parent / "fixtures" / "llm"
HEADERS = {"x-service-secret": TEST_SECRET}
USER = {"x-user-context": '{"user_id": "u1", "role": "teacher", "school_id": "s1"}'}
OTHER = {"x-user-context": '{"user_id": "u2", "role": "student", "school_id": "s1"}'}
SVG = '<svg class="m-svg"'
FIG_SVG = '<svg class="fig-svg"'


#: Where each golden document sits in the curriculum, which decides its layout (#192).
POSITION = {"worksheet_quadratics": ("KS4", "GCSE")}


def document(name: str = "worksheet_quadratics", **meta: Any) -> dict[str, Any]:
    value = json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))["value"]
    key_stage, year_group = POSITION.get(name, ("KS3", "Year 7"))
    return {
        **copy.deepcopy(value),
        "id": "0d8b6e2c-1111-4a1a-9c8f-000000000001",
        "meta": {
            "topic": value["title"],
            "skill": "Quadratic equations",
            "timeMinutes": 10,
            "totalMarks": 10,
            "questionCount": 6,
            "keyStage": key_stage,
            "yearGroup": year_group,
            **meta,
        },
        "provenance": {"promptVersion": "worksheet-builder.generate@1", "model": "fake"},
    }


# --- maths -------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("plain", "latex"),
    [
        ("x^2 - 7x + 12 = 0", "x^{2} - 7x + 12 = 0"),
        ("2x^2 - 8x = 0", "2x^{2} - 8x = 0"),
        ("40 cm^2", r"40 \,\mathrm{cm}^{2}"),
        ("3/4 * 24", r"\frac{3}{4} \times  24"),
        ("sqrt(20)", r"\sqrt{20}"),
        ("2.5 <= x < 7", r"2.5 \le  x < 7"),
        ("x^(n+1)", "x^{n+1}"),
    ],
)
def test_plain_calculator_syntax_becomes_latex(plain: str, latex: str) -> None:
    assert plain_to_latex(plain) == latex


def test_maths_runs_are_typeset_and_words_stay_text() -> None:
    out = str(
        render_maths("Solve x^2 - 4x - 1 = 0, giving your answers to 2 decimal places.", latex=True)
    )
    assert out.startswith("Solve ") and out.count(SVG) == 1
    assert ", giving your answers to 2 decimal places." in out
    assert "vertical-align:" in out and "<path" in out  # glyph paths, no font needed

    mixed = str(
        render_maths(
            "A rectangle has area 40 cm^2 and its length is 3 cm more than its width w. "
            "Show that w^2 + 3w - 40 = 0 and solve it.",
            latex=True,
        )
    )
    assert mixed.count(SVG) == 2 and "its width w. Show that" in mixed

    # Without the flag nothing is typeset, and HTML is always escaped.
    plain = str(render_maths("Is 3 < 5 & 7 > 2? <b>", latex=False))
    assert plain == "Is 3 &lt; 5 &amp; 7 &gt; 2? &lt;b&gt;"
    assert str(render_maths("", latex=True)) == ""
    # Markdown bold from the model prints bold; a lone ** or a product stays as it is.
    assert str(render_maths("The **mode** is 2", latex=True)) == "The <strong>mode</strong> is 2"
    assert str(render_maths("2 ** 3 and **", latex=False)) == "2 ** 3 and **"
    # Prose with numbers but no operators stays prose.
    prose = str(
        render_maths("Using the digits 1, 0, 5, 8, 2, 9, make the largest number.", latex=True)
    )
    assert SVG not in prose


def test_explicit_delimiters_and_fallback() -> None:
    out = str(render_maths(r"Find $\frac{3}{4}$ of 24 and \(x^2\)."))
    assert out.count(SVG) == 2 and out.startswith("Find ") and out.endswith(".")
    bad = str(render_maths(r"Look: $\frac{$", latex=True))
    assert '<code class="m-plain">' in bad and "<script" not in bad


# --- figures -----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("spec", "expect"),
    [
        ({"kind": "rectangle", "params": {"width": 8, "height": 5}}, "8 cm"),
        (
            {"kind": "triangle", "params": {"base": 6, "height": 8, "hypotenuse_label": "10 cm"}},
            "10 cm",
        ),
        ({"kind": "line", "params": {"m": 2, "c": -1}}, "<line"),
        ({"kind": "quadratic", "params": {"a": 1, "b": -2, "c": -3}}, "<polyline"),
        (
            {
                "kind": "bars",
                "params": {"labels": ["A", "B"], "values": [3, 5]},
                "caption": "Votes",
            },
            "Votes",
        ),
    ],
)
def test_figures_render_svg(spec: dict[str, Any], expect: str) -> None:
    out = str(render_figure(spec))
    assert out.startswith('<figure class="fig fig-') and "<svg" in out and expect in out
    assert 'stroke="' in out or 'fill="' in out  # presentation attributes, not CSS


@pytest.mark.parametrize(
    ("spec", "expect"),
    [
        # A ten frame is ten cells with the first `filled` of them holding a counter.
        ({"kind": "ten_frame", "params": {"filled": 7}}, 10),
        ({"kind": "counters", "params": {"count": 8}}, 8),
        ({"kind": "array", "params": {"rows": 3, "columns": 4}}, 12),
        ({"kind": "fraction_bar", "params": {"parts": 8, "shaded": 3}}, 8),
        ({"kind": "fraction_circle", "params": {"parts": 6, "shaded": 5}}, 6),
    ],
)
def test_primary_figures_draw_the_right_number_of_parts(spec: dict[str, Any], expect: int) -> None:
    out = str(render_figure(spec))
    drawn = out.count("<rect") + out.count("<circle") + out.count("<path")
    assert drawn >= expect
    assert out.startswith('<figure class="fig fig-') and "<svg" in out


def test_a_shaded_fraction_shows_exactly_the_parts_asked_for() -> None:
    out = str(render_figure({"kind": "fraction_bar", "params": {"parts": 8, "shaded": 3}}))
    # Shaded parts carry the accent fill; the rest are white.
    assert out.count('fill-opacity="0.55"') == 3
    assert out.count('fill="#ffffff"') == 5


def test_a_number_line_labels_every_step_and_draws_its_jumps() -> None:
    out = str(render_figure({"kind": "number_line", "params": {"max": 10, "jumps": [3, 4]}}))
    for value in range(11):
        assert f">{value}</text>" in out
    assert "+3" in out and "+4" in out


def test_a_clock_puts_both_hands_on_the_face() -> None:
    out = str(render_figure({"kind": "clock", "params": {"hour": 3, "minute": 30}}))
    assert out.count('stroke-linecap="round"') >= 2  # hour and minute hands


def test_a_named_shape_has_that_many_corners() -> None:
    hexagon = str(render_figure({"kind": "shape", "params": {"name": "hexagon"}}))
    assert hexagon.count(",") == 6  # six points in the polygon
    assert "<circle" in str(render_figure({"kind": "shape", "params": {"name": "circle"}}))


def test_figures_refuse_to_grow_without_limit() -> None:
    # A question that asks for a hundred counters must not push the page over.
    out = str(render_figure({"kind": "counters", "params": {"count": 100}}))
    assert out.count("<circle") == 20


def test_reward_and_self_check_icons() -> None:
    assert "<svg" in str(icon("star")) and "Challenge" in str(icon("star"))
    assert str(icon("unknown-name")) == ""
    row = str(self_check())
    assert row.count("<svg") == 3
    for label in ("Easy", "Just right", "Tricky"):
        assert label in row
    assert str(stars(3)).count("<svg") == 3
    assert str(stars(99)).count("<svg") == 5  # a reward row stays a row


def test_unknown_or_missing_figure_renders_nothing() -> None:
    assert str(render_figure(None)) == ""
    assert (
        str(render_figure({"kind": "bars", "params": {"labels": ["A"], "values": []}})).count(
            "<svg"
        )
        == 0
    )
    with pytest.raises(ValueError):
        render_figure({"kind": "hexagon"})


# --- HTML --------------------------------------------------------------------------------------


def test_worksheet_and_answer_sheet_html() -> None:
    doc = document()
    doc["sections"][1]["questions"][0]["figure"] = {
        "kind": "rectangle",
        "params": {"width": 8, "height": 5},
    }
    sheet = render_html(doc, answers=False, theme="colourful")
    answers = render_html(doc, answers=True, theme="printer_friendly", hints=True)

    assert '<html lang="en-GB" data-theme="colourful" data-kind="worksheet"' in sheet
    assert '<html lang="en-GB" data-theme="printer_friendly" data-kind="answers"' in answers
    assert "<title>Solving quadratic equations</title>" in sheet
    assert "<title>Solving quadratic equations — Answers</title>" in answers
    assert "Resourceful Learning" in sheet and "Ref 0d8b6e2c" in sheet
    # Sections are panels with a badge and the key stage's own names (#193-#197).
    for section in ("Retrieval", "Core Practice", "Challenge"):
        assert section in sheet and section in answers
    assert sheet.count('class="panel') >= 3
    assert '<span class="badge">A</span>' in sheet  # lettered at GCSE, numbered at primary
    assert "Quadratic equations" in sheet  # meta skill
    # The pill says where the sheet sits, and never says GCSE twice.
    assert '<span class="year">GCSE</span>' in sheet
    assert '<span class="stage">' not in sheet
    # A question's class list now carries where its figure sits (#243), so count the prefix.
    assert sheet.count('<li class="question') == 6 and answers.count('<li class="question') == 6
    assert sheet.count(SVG) >= 8  # worked example + latex stems typeset
    # A figure now says where it sits, so print.css can lay it out (#243).
    assert '<figure class="fig fig-rectangle" data-place=' in sheet

    # Answers only on the answer sheet; answer space only on the worksheet.
    assert "x = 3 or x = 4" not in sheet and 'class="answer-space' in sheet
    assert 'class="answer-line"' in answers and 'class="answer-space' not in answers
    assert answers.count(SVG) > sheet.count(SVG)  # answers and solution steps are typeset too
    assert "Difference of two squares" in answers and "Difference of two squares" not in sheet
    # Name and date are for writing on, so the answer sheet says "Teacher copy" instead.
    assert "Name <span" in sheet and "Name <span" not in answers
    assert "Teacher copy" in answers and "Teacher copy" not in sheet
    # The challenge heading is the key stage's word for it (#192); this document is GCSE.
    assert "<h2>Exam challenge</h2>" in sheet
    assert "Find a quadratic equation whose roots are" in sheet


def test_mcq_options_hints_and_escaping() -> None:
    doc = document("worksheet_cells")
    doc["sections"][0]["questions"][0]["hint"] = "Think about <waste>"
    sheet = render_html(doc, answers=False, hints=True)
    answers = render_html(doc, answers=True, hints=True)
    assert sheet.count('data-letter="') == 4 and 'class="correct"' not in sheet
    assert answers.count('class="correct"') == 1 and 'data-letter="A" class="correct"' in answers
    assert "Hint: Think about &lt;waste&gt;" in sheet and "Hint:" not in answers
    assert "Hint:" not in render_html(doc, answers=False, hints=False)


def test_theme_choice_key_and_filename() -> None:
    doc = document()
    assert theme_for(doc, {"style": "colourful"}, None) == "colourful"
    assert theme_for(doc, {"style": "colourful"}, "printer_friendly") == "printer_friendly"
    assert theme_for(doc, {"style": "bogus"}, "bogus") == "printer_friendly"
    assert theme_for(doc, None, None) == "printer_friendly"

    key = pdf_key(doc, answers=False, theme="colourful", hints=False)
    assert key == pdf_key(copy.deepcopy(doc), answers=False, theme="colourful", hints=False)
    assert (
        len(
            {
                key,
                pdf_key(doc, answers=True, theme="colourful", hints=False),
                pdf_key(doc, answers=False, theme="printer_friendly", hints=False),
                pdf_key(doc, answers=False, theme="colourful", hints=True),
            }
        )
        == 4
    )
    changed = document(totalMarks=11)
    assert pdf_key(changed, answers=False, theme="colourful", hints=False) != key
    assert content_key("a", "b") != content_key("ab", "")

    assert filename(doc, answers=False) == "solving-quadratic-equations.pdf"
    assert filename(doc, answers=True) == "solving-quadratic-equations-answers.pdf"
    assert filename({"title": "??"}, answers=False) == "worksheet.pdf"


def test_pdf_cache_serves_the_second_request_from_disk(tmp_path: Path) -> None:
    cache = PdfCache(tmp_path / "render")
    assert cache.get("k") is None
    path = cache.put("k", b"%PDF-1.7 fake")
    assert cache.get("k") == path and path.read_bytes().startswith(b"%PDF")
    assert cache.render("k", "<html></html>") == (path, True)  # no WeasyPrint needed on a hit


# --- routes (database) -------------------------------------------------------------------------


@pytest.fixture
def stored(migrated_url: str, tmp_path: Path) -> Iterator[tuple[TestClient, str]]:
    doc = document()
    settings = make_settings(
        database_url=migrated_url, features_enabled="worksheet-builder", media_dir=tmp_path
    )

    async def seed() -> str:
        database = Database(migrated_url)
        try:
            async with database.session() as session:
                row = WorksheetRow(
                    id=uuid.UUID(doc["id"]),
                    user_id="u1",
                    school_id="s1",
                    topic_id=431,
                    tool_version="0.1.0",
                    request={"style": "colourful", "curriculum": {"topicId": 431}},
                    document=doc,
                    created_at=datetime.now(UTC),
                )
                await session.merge(row)
                await session.commit()
        finally:
            await database.dispose()
        return doc["id"]

    doc_id = asyncio.run(seed())
    app = create_app(settings)
    with TestClient(app) as client:
        yield client, doc_id


@pytest.mark.db
def test_html_route_serves_owner_with_stored_theme(stored: tuple[TestClient, str]) -> None:
    client, doc_id = stored
    res = client.get(f"/tools/worksheet-builder/{doc_id}/html", headers={**HEADERS, **USER})
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/html")
    assert 'data-theme="colourful" data-kind="worksheet"' in res.text  # from the stored request
    answers = client.get(
        f"/tools/worksheet-builder/{doc_id}/html",
        params={"answers": "true", "theme": "printer_friendly"},
        headers={**HEADERS, **USER},
    )
    assert 'data-theme="printer_friendly" data-kind="answers"' in answers.text
    assert (
        client.get(
            f"/tools/worksheet-builder/{doc_id}/html", headers={**HEADERS, **OTHER}
        ).status_code
        == 403
    )
    assert client.get(f"/tools/worksheet-builder/{doc_id}/html", headers=HEADERS).status_code == 401
    assert (
        client.get(
            f"/tools/worksheet-builder/{uuid.uuid4()}/html", headers={**HEADERS, **USER}
        ).status_code
        == 404
    )
    bad_theme = client.get(
        f"/tools/worksheet-builder/{doc_id}/html",
        params={"theme": "neon"},
        headers={**HEADERS, **USER},
    )
    assert bad_theme.status_code == 422


@pytest.mark.db
def test_html_route_says_how_many_pages_the_sheet_prints_as(stored: tuple[TestClient, str]) -> None:
    """#298: the preview that frames this HTML gets the count in a header rather than guessing.

    Skipped as a number, not as a route: on a host without Pango the page still has to be served,
    so the header is simply absent and the preview shows no count.
    """
    client, doc_id = stored
    res = client.get(f"/tools/worksheet-builder/{doc_id}/html", headers={**HEADERS, **USER})
    assert res.status_code == 200
    if not pdf_available():
        assert "x-page-count" not in res.headers
        return
    assert int(res.headers["x-page-count"]) >= 1


@pytest.mark.db
def test_pdf_route_streams_or_reports_unavailable(
    stored: tuple[TestClient, str], tmp_path: Path
) -> None:
    client, doc_id = stored
    res = client.get(f"/tools/worksheet-builder/{doc_id}/pdf", headers={**HEADERS, **USER})
    if not pdf_available():
        assert res.status_code == 503 and res.json()["error"]["code"] == "RENDER_UNAVAILABLE"
        return
    assert res.status_code == 200, res.text[:200]
    assert res.headers["content-type"] == "application/pdf"
    assert res.headers["content-disposition"].startswith(
        'attachment; filename="solving-quadratic-equations.pdf"'
    )
    assert res.headers["x-cache"] == "MISS" and res.content.startswith(b"%PDF")
    again = client.get(
        f"/tools/worksheet-builder/{doc_id}/pdf",
        params={"download": "false"},
        headers={**HEADERS, **USER},
    )
    assert again.headers["x-cache"] == "HIT" and again.headers["content-disposition"].startswith(
        "inline"
    )
    answers = client.get(
        f"/tools/worksheet-builder/{doc_id}/pdf",
        params={"answers": "true"},
        headers={**HEADERS, **USER},
    )
    assert (
        answers.headers["x-cache"] == "MISS"
        and "-answers.pdf" in answers.headers["content-disposition"]
    )
    assert list((tmp_path / "render" / "worksheets").glob("*.pdf")).__len__() == 2


# --- real PDFs (WeasyPrint) --------------------------------------------------------------------


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize(
    "name", ["worksheet_quadratics", "worksheet_place_value_gemini", "worksheet_cells"]
)
def test_golden_documents_render_to_a4_pdf_within_budget(name: str, tmp_path: Path) -> None:
    from pypdf import PdfReader

    doc = document(name)
    cache = PdfCache(tmp_path)
    for answers in (False, True):
        started = time.perf_counter()
        path, cached = render_pdf(cache, doc, answers=answers, theme="colourful")
        elapsed = time.perf_counter() - started
        # A guard against pathological slowness, not a product target: a teacher waits ~20s for
        # the model before this runs at all. Raised from 3.0s with #322, which asks the formatter
        # to avoid splitting a panel — the thing that stopped panels printing as empty bordered
        # strips. Measured over three runs of these three documents: ~17.2s before, ~18.5s after.
        # 3.0s was already tight enough to fail intermittently on a loaded machine without it.
        assert not cached and elapsed < 5.0, f"{name} answers={answers} took {elapsed:.1f}s"
        reader = PdfReader(io.BytesIO(path.read_bytes()))
        assert 1 <= len(reader.pages) <= 3
        box = reader.pages[0].mediabox
        assert round(float(box.width)) == 595 and round(float(box.height)) == 842  # A4
        text = " ".join(" ".join(page.extract_text() for page in reader.pages).split())
        assert doc["title"] in text and "Page 1 of" in text
        assert doc["sections"][0]["title"] in text
        assert ("Answers" in text) is answers
    assert render_pdf(cache, doc, answers=True, theme="colourful")[1] is True


# --- key stage (#192) ----------------------------------------------------------------------------


def page_summary(html: str) -> dict[str, Any]:
    """What a printed page looks like, reduced to the rows of the client's key-stage matrix.

    The whole HTML is too brittle to freeze — a colour change would rewrite six fixtures — so the
    golden file holds what #192 is actually about: type, density, visuals and answer space.
    """

    def last(pattern: str) -> str:
        # The tokens' :root block comes after print.css's defaults, so the last win is the page's.
        found = re.findall(pattern, html, re.S)
        return found[-1] if found else ""

    def tag(attribute: str) -> str:
        # From the <html> element, not from the key-stage selectors further down the stylesheet.
        found = re.search(rf'<html[^>]*{attribute}="([^"]+)"', html)
        return found.group(1) if found else ""

    return {
        "keyStage": tag("data-key-stage"),
        "feel": tag("data-feel"),
        "body": last(r"--ks-body: ([^;]+);"),
        "heading": last(r"--ks-heading: ([^;]+);"),
        "lineHeight": last(r"--ks-line-height: ([^;]+);"),
        "questionGap": last(r"--ks-question-gap: ([^;]+);"),
        "answerBox": last(r"--ks-answer-box: ([^;]+);"),
        "questions": html.count('<li class="question'),
        "marksPrinted": html.count('class="marks"'),
        "plainAnswerSpaces": html.count('class="answer-space"'),
        "tallAnswerSpaces": html.count('class="answer-space tall'),
        "challenge": last(r'<section class="panel challenge".*?<h2>([^<]+)</h2>'),
        "columns": last(r"--ks-columns: ([^;]+);"),
        "badge": "letter" if re.search(r'<span class="badge">[A-E]</span>', html) else "number",
    }


def test_the_same_worksheet_at_every_key_stage() -> None:
    """One worksheet per key stage, against the golden file — the acceptance criterion for #192."""
    pages = {
        code: page_summary(render_html(document(keyStage=code, yearGroup=""), answers=False))
        for code in ("EYFS", "KS1", "KS2", "KS3", "KS4", "KS5")
    }
    golden_path = Path(__file__).parent / "fixtures" / "key_stage_pages.json"
    expected = json.loads(golden_path.read_text(encoding="utf-8"))
    assert pages == expected, (
        "The rendered pages no longer match docs/design's key-stage matrix. If the tokens changed "
        f"on purpose, update {golden_path.name} and say why in the PR."
    )


def test_ks1_and_gcse_are_different_documents() -> None:
    """Type size, density, visuals and answer space — the four things the matrix promises."""
    ks1 = render_html(document(keyStage="KS1", yearGroup="Year 2"), answers=False)
    gcse = render_html(document(keyStage="KS4", yearGroup="GCSE"), answers=False)

    # Type.
    assert "--ks-body: 18pt;" in ks1 and "--ks-body: 11pt;" in gcse
    assert 'data-feel="playful"' in ks1 and 'data-feel="exam-focused"' in gcse

    # Density: the question gap and the panel around each question at primary.
    assert "--ks-question-gap: 6mm;" in ks1 and "--ks-question-gap: 3.5mm;" in gcse
    assert 'html[data-key-stage="KS1"] .question { grid-template-columns: auto 1fr; }' in ks1

    # Visuals: a KS1 figure is drawn large, an A Level one is not.
    assert 'html[data-key-stage="KS1"] .fig-svg' in ks1

    # Answer space: one box whatever the marks at KS1, ruled lines by marks at GCSE.
    assert 'class="answer-space tall' not in ks1
    assert 'class="answer-space tall' in gcse

    # Marks are printed for an exam sheet and not for a six year old.
    assert 'class="marks"' not in ks1 and 'class="marks"' in gcse
    assert "<h2>Star challenge</h2>" in ks1 and "<h2>Exam challenge</h2>" in gcse


# --- the five templates (#193-#197) --------------------------------------------------------------

SAMPLE_THEMES = {
    "ks1": "colourful",
    "ks2": "colourful",
    "ks3": "colourful",
    "ks4": "printer_friendly",
    "ks5": "printer_friendly",
}


def sample(name: str) -> dict[str, Any]:
    """The committed sample worksheet for a key stage — what a sheet of that age looks like."""
    return sample_document(name)


@pytest.mark.parametrize("name", sorted(SAMPLE_THEMES))
def test_each_sample_renders_the_furniture_of_its_key_stage(name: str) -> None:
    doc = sample(name)
    html = render_html(doc, answers=False, theme=SAMPLE_THEMES[name])

    # The header says who the sheet is for and where it sits in the curriculum.
    assert f'data-key-stage="{doc["meta"]["keyStage"]}"' in html
    assert doc["meta"]["subject"] in html and doc["meta"]["yearGroup"] in html
    assert "Name <span" in html
    for section in doc["sections"]:
        assert escape(section["title"]) in html
    assert html.count('<li class="question') == doc["meta"]["questionCount"]


def test_primary_sheets_are_panels_and_pictures() -> None:
    """KS1 and KS2: numbered coloured panels, no marks at KS1, a reward and a self check."""
    ks1 = render_html(sample("ks1"), answers=False, theme="colourful")
    ks2 = render_html(sample("ks2"), answers=False, theme="colourful")

    assert '<span class="badge">1</span>' in ks1 and '<span class="badge">1</span>' in ks2
    assert "--ks-tint-0: #eff6ff;" in ks1  # panels are tinted from the key stage's palette
    assert 'data-tint="1"' in ks1

    # A six year old is not shown mark allocations; a ten year old is.
    assert 'class="marks"' not in ks1 and 'class="marks-pill"' not in ks1
    assert 'class="marks"' in ks2 and 'class="marks-pill"' in ks2

    # Pictures do the work: every sample KS1 picture question carries a figure.
    assert ks1.count("<figure") >= 2 and "m-svg" in ks1

    # One mark at primary is a box beside the question, not a band under it.
    assert 'class="answer-space inline"' in ks1

    # The end of the sheet: well done, stars, three faces.
    assert "Well done!" in ks1 and ks1.count('aria-label="Challenge"') >= 3  # the star row
    for label in ("Easy", "Just right", "Tricky"):
        assert label in ks1
    assert "You can do it!" in ks1  # the mascot bubble; the art itself is #201


def test_secondary_sheets_are_lettered_with_marks() -> None:
    """KS3, GCSE and A Level: lettered sections, marks in brackets, exam furniture at GCSE."""
    ks3 = render_html(sample("ks3"), answers=False, theme="colourful")
    gcse = render_html(sample("ks4"), answers=False, theme="printer_friendly")
    alevel = render_html(sample("ks5"), answers=False, theme="printer_friendly")

    for html in (ks3, gcse, alevel):
        assert '<span class="badge">A</span>' in html and '<span class="badge">B</span>' in html
        assert 'class="marks">[' in html
        assert 'class="meta-strip"' in html  # approx time, marks, questions

    # Questions are numbered once across the whole sheet, not restarted in each section.
    assert '<span class="num">7.</span>' in ks3

    # GCSE: class on the name line, tier and board in the header, key skills, next steps.
    assert "Class <span" in gcse and "Higher tier" in gcse and "AQA" in gcse
    assert "Key skills in this worksheet" in gcse
    assert "Next steps" in gcse and gcse.count('class="tickbox"') == 4
    for label in ("Confident", "Getting there", "Need to revisit"):
        assert label in gcse

    # A Level: one column, no reward panel, extension instead of a challenge.
    assert "--ks-columns: 1;" in alevel
    assert "Well done!" not in alevel and "Extension" in alevel
    assert "Class <span" not in ks3 and "Key skills in this worksheet" not in ks3


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("name", sorted(SAMPLE_THEMES))
def test_each_sample_prints_on_a4_within_three_pages(name: str, tmp_path: Path) -> None:
    """Every sample is a real A4 PDF, short enough to hand out, with every question on it."""
    from pypdf import PdfReader

    doc = sample(name)
    cache = PdfCache(tmp_path)
    started = time.monotonic()
    path, _ = render_pdf(cache, doc, answers=False, theme=SAMPLE_THEMES[name])
    assert time.monotonic() - started < 6

    reader = PdfReader(str(path))
    assert 1 <= len(reader.pages) <= 3
    box = reader.pages[0].mediabox
    assert abs(float(box.width) - 595) < 2 and abs(float(box.height) - 842) < 2

    text = " ".join(page.extract_text() for page in reader.pages)
    for section in doc["sections"]:
        assert section["title"] in text


# --- blocks (#222) -------------------------------------------------------------------------------


def _blocks_in(html: str) -> list[str]:
    return re.findall(r'data-block="([a-z-]+)"', html)


def test_every_panel_says_which_block_it_is() -> None:
    """The sheet is a sequence of named blocks, and the markup says so - that is what the print
    layout spans and what the template designer addresses."""
    from app.core.render.blocks import BLOCKS

    html = render_html(sample_document("KS1"), answers=False, theme="colourful")
    kinds = _blocks_in(html)
    assert kinds, "no blocks were stamped"
    assert set(kinds) <= set(BLOCKS), f"unknown block kinds: {set(kinds) - set(BLOCKS)}"
    assert "worked-example" in kinds and "challenge" in kinds
    assert "well-done" in kinds and "self-assessment" in kinds
    # One panel, one block: every rendered panel carries a kind.
    assert len(kinds) == html.count('<section class="panel')


def test_blocks_come_down_the_sheet_in_their_settled_order() -> None:
    """A worked example never follows the challenge, and the well done panel is never first."""
    from app.core.render.blocks import BLOCK_ORDER

    rank = {kind: i for i, kind in enumerate(BLOCK_ORDER)}
    for code in sample_key_stages():
        html = render_html(sample_document(code), answers=False, theme="colourful")
        kinds = _blocks_in(html)
        settled = ("worked-example", "challenge", "well-done", "self-assessment")
        fixed = [k for k in kinds if k in settled]
        ranks = [rank[k] for k in fixed]
        assert ranks == sorted(ranks), f"{code}: blocks out of order -> {fixed}"


def test_a_block_asks_for_the_width_its_content_needs() -> None:
    """A KS1 worked example is happy in half a row; a GCSE one, with a longer method, is not."""
    primary = render_html(sample_document("KS1"), answers=False, theme="colourful")
    secondary = render_html(sample_document("KS4"), answers=False, theme="colourful")

    def span_of(html: str, kind: str) -> str:
        pattern = rf'data-block="{kind}"\s+data-span="(full|half)"'
        match = re.search(pattern, html)
        assert match, f"no span stamped on {kind}"
        return match.group(1)

    assert span_of(primary, "worked-example") == "half"
    assert span_of(secondary, "worked-example") == "full"


def test_the_blocks_route_serves_the_palette() -> None:
    """The designer reads its palette from here, so the route has to exist and has to sit ahead
    of `/{document_id}` in the router - a single-segment path is otherwise swallowed by it."""
    from app.core.render.blocks import BLOCK_ORDER

    settings = make_settings(features_enabled="worksheet-builder")
    with TestClient(create_app(settings)) as client:
        response = client.get("/tools/worksheet-builder/blocks", headers={**HEADERS, **USER})

    assert response.status_code == 200, response.text
    blocks = response.json()["blocks"]
    assert [block["kind"] for block in blocks] == list(BLOCK_ORDER)
    assert all(block["label"] and block["description"] and block["group"] for block in blocks)


# --- a question draws what it talks about (#232) -------------------------------------------------


def test_a_question_carries_a_typed_figure() -> None:
    """The model fills a flat, named spec — a free-form object gave it nothing to fill in, which
    is why every sheet came out as words where the design has pictures."""
    from app.core.schemas.question import Question

    question = Question.model_validate(
        {
            "id": "1",
            "stem": "How many squares?",
            "answer": "4",
            "figure": {"kind": "counters", "count": 4, "perRow": 4},
        }
    )
    assert question.figure is not None
    assert question.figure.kind == "counters"
    # params() speaks the snake_case the drawing code reads, and drops everything unset.
    assert question.figure.params() == {"count": 4, "per_row": 4}


def test_the_renderer_takes_the_old_shape_and_the_new_one() -> None:
    """Worksheets stored before #232 carry {kind, params}; they must keep printing."""
    flat = render_figure({"kind": "ten_frame", "filled": 4})
    nested = render_figure({"kind": "ten_frame", "params": {"filled": 4}})
    assert FIG_SVG in flat and FIG_SVG in nested
    assert str(flat) == str(nested)
    # Nonsense draws nothing rather than breaking the page.
    assert render_figure({"count": 3}) == ""
    assert render_figure(None) == ""


def test_the_prompt_asks_for_a_drawing_and_bans_what_the_sanitiser_strips() -> None:
    """The prompt and the sanitiser have to agree, or the model draws what we then throw away.

    This replaced a check that every one of the fifteen figure kinds appeared in the prompt.
    That list was the defect: fifteen maths primitives could not serve 1622 topics, so a Year 10
    biology question reached for the nearest shape and printed a blue diamond (#398).
    """
    from app.core.render.svg import ALLOWED_TAGS
    from app.tools.worksheet_builder import prompts

    # Everything the model is told it may use must survive sanitising.
    for element in ("path", "rect", "circle", "line", "polygon", "text", "marker"):
        assert element in prompts.FIGURES, f"the prompt never offers <{element}>"
        assert element in ALLOWED_TAGS, f"the prompt offers <{element}> but it is stripped"

    # And everything it is told to avoid must in fact be stripped.
    for banned in ("script", "style", "image", "foreignObject", "href"):
        assert banned in prompts.FIGURES, f"the prompt does not warn against {banned}"
        assert banned not in ALLOWED_TAGS

    # The two rules that make a drawing worth printing at all.
    assert "shows" in prompts.FIGURES, "the model is never asked what it drew"
    assert "DRAW WHAT IS TRUE" in prompts.FIGURES
    assert "WHEN NOT TO DRAW" in prompts.FIGURES


def test_a_primary_sheet_is_told_to_draw() -> None:
    """A six-year-old counts apples, so primary asks for figures far more insistently."""
    from app.tools.worksheet_builder import prompts
    from app.tools.worksheet_builder.context import WorksheetContext
    from app.tools.worksheet_builder.plan import make_plan
    from app.tools.worksheet_builder.schemas import CurriculumRef, WorksheetInput

    def prompt_for(key_stage: str, year: str) -> str:
        context = WorksheetContext(
            topic_id=1,
            topic_name="Counting",
            unit_id=1,
            unit_name="Number",
            subject_id=9,
            subject_name="Maths",
            objectives=("count to 10",),
            key_stage=key_stage,
            year_group=year,
            difficulty_notes="",
            exam_board_notes="",
        )
        request = WorksheetInput(
            curriculum=CurriculumRef(keyStage=key_stage, yearGroup=year, subjectId=9, topicId=1)
        )
        return prompts.user_prompt(request, context, make_plan(request))

    primary = prompt_for("KS1", "Year 1")
    secondary = prompt_for("KS4", "GCSE")

    # Primary still asks for pictures more insistently, but by saying what a picture is *for*
    # rather than naming maths kinds at a sheet that may not be maths (#398).
    assert "quicker than reading about it" in primary
    assert "a structure, a measurement" in secondary
    # The subject decides what gets drawn, so the subject has to be in the instruction.
    assert "Maths" in primary


# --- the sheet uses its whole width (#221) -------------------------------------------------------


def _section_panels(page: Any) -> list[tuple[float, float, str]]:
    """The panels inside ``.sections`` on a laid-out page, as (x, width, span).

    The challenge box and the footer panels sit outside that container and are laid out on their
    own, so they are not evidence either way about the columns. WeasyPrint exposes no public box
    tree, hence ``_page_box``; a panel that runs on to the next page appears once per fragment.
    """
    found: list[tuple[float, float, str]] = []

    def walk(box: Any, inside: bool) -> None:
        element = getattr(box, "element", None)
        classes = (element is not None and element.get("class")) or ""
        here = inside or classes == "sections"
        if here and box.element_tag == "section" and "panel" in classes:
            span = (element is not None and element.get("data-span")) or "half"
            found.append((box.position_x, box.width, span))
        for child in getattr(box, "children", ()):
            walk(child, here)

    walk(page._page_box, False)
    return found


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
def test_no_page_prints_down_one_half_of_the_sheet() -> None:
    """#221: ``column-fill: auto`` ran the first column to the foot of the page before it started
    the second, so every continuation page printed down the left half and left the right half of
    the paper blank.

    #374 settled it a different way: ``.sections`` is one column, so every panel takes the whole
    measure and there is no second column to leave unused. This used to count how many of the
    key stage's columns the half-width panels occupied; what it checks now is the thing that
    actually protects the reader — that no panel prints narrow, whatever its ``data-span``.
    """
    import weasyprint

    for code in sample_key_stages():
        html = render_html(sample_document(code), answers=False, theme="colourful")
        for number, page in enumerate(weasyprint.HTML(string=html).render().pages, 1):
            widths = [width for _x, width, _span in _section_panels(page)]
            if not widths:
                continue
            measure = max(widths)
            narrow = [round(w) for w in widths if w < measure * 0.9]
            assert not narrow, (
                f"{code} page {number}: panel(s) {narrow}px wide against a {round(measure)}px "
                "measure — the sheet is printing down part of the page"
            )


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
def test_every_block_gets_the_full_measure() -> None:
    """Every panel takes the whole measure since #374, whatever ``data-span`` says.

    This asked for the opposite until #374: a half width and a full width on the same page, which
    is what two grid columns gave and what printed an empty tinted box whenever a row of two
    broke across a page. ``data-span`` is still what #222 decides and still travels on the
    markup for the renderer and the template builder; it no longer picks a grid track.
    """
    import weasyprint

    html = render_html(sample_document("KS2"), answers=False, theme="colourful")
    marked = html.replace(
        '<section class="panel" id="section-',
        '<section data-span="full" class="panel" id="section-',
        1,
    )
    assert 'data-span="full"' in marked, "the sample has no section panel to mark"

    page = weasyprint.HTML(string=marked).render().pages[0]
    widths = sorted({round(width) for _, width, _span in _section_panels(page)})
    assert len(widths) == 1, f"panels printed at different widths: {widths}"


def test_a_panel_takes_the_width_the_school_gave_it() -> None:
    """#290: the width control worked on question blocks and did nothing on the panels.

    A Tip / Hint Box set to "the whole row" stayed half a row while the Word Problem above it
    widened, because the panels were furniture the arrangement never reached.
    """
    from app.core.render.template import WorksheetTemplate

    document = sample_document("KS2")
    template = WorksheetTemplate.model_validate(
        {
            "blocks": [
                {"kind": "short-questions"},
                {"kind": "word-problem", "span": "full"},
                {"kind": "tip", "span": "full"},
                {"kind": "well-done", "span": "half"},
                {"kind": "self-assessment", "span": "half"},
            ]
        }
    )
    html = render_html(document, answers=False, theme="colourful", template=template)

    def span_of(block: str) -> str:
        match = re.search(rf'data-block="{block}"[^>]*data-span="([a-z]+)"', html)
        assert match, f"{block} is not on the sheet"
        return match.group(1)

    assert span_of("tip") == "full"
    # The two beside each other keep the half they asked for, so they share one row.
    assert span_of("well-done") == "half"
    assert span_of("self-assessment") == "half"


def test_a_lone_panel_fills_its_row_rather_than_leaving_it_half_empty() -> None:
    """#290: a half with nobody beside it used to print with white space where its partner
    would have been, which reads as something missing rather than as a layout."""
    from app.core.render.template import WorksheetTemplate

    document = sample_document("KS2")
    template = WorksheetTemplate.model_validate(
        {"blocks": [{"kind": "short-questions"}, {"kind": "tip", "span": "half"}]}
    )
    html = render_html(document, answers=False, theme="colourful", template=template)
    match = re.search(r'data-block="tip"[^>]*data-span="([a-z]+)"', html)
    assert match and match.group(1) == "full"


def test_a_school_template_rearranges_the_sheet() -> None:
    """#224: the block list a school saves in the designer has to change the printed sheet, or the
    editor is a control that does nothing."""
    from app.core.render.template import WorksheetTemplate

    document = sample_document("KS2")
    plain = _blocks_in(render_html(document, answers=False, theme="colourful"))
    assert plain.index("worked-example") < plain.index("picture-question")

    template = WorksheetTemplate.model_validate(
        {
            "blocks": [
                {"kind": "picture-question", "span": "full", "title": "Look and count"},
                {"kind": "short-questions"},
                {"kind": "worked-example", "show": False},
            ]
        }
    )
    html = render_html(document, answers=False, theme="colourful", template=template)
    kinds = _blocks_in(html)

    assert kinds[0] == "picture-question"  # moved to the front
    assert "worked-example" not in kinds  # switched off, deliberately
    assert "Look and count" in html  # the school's own heading
    assert 'data-span="full"' in html  # the width it asked for
    # And nothing it did not place (#263). This used to keep the unnamed blocks, which meant a
    # teacher who arranged two panels still got the whole key-stage sheet.
    assert kinds == ["picture-question", "short-questions"]
    assert "self-assessment" not in kinds


def test_a_picture_url_is_left_relative_for_the_browser(tmp_path: Path) -> None:
    """One worksheet is read in two places, and only a relative URL works in both (#258).

    `http://server:5002` resolves inside the compose network and nowhere else, so baking it into
    the sheet printed the picture into the PDF and showed the alt text on screen. The URL stays as
    the teacher's upload gave it; WeasyPrint is handed a base instead.
    """
    from app.core.render.template import WorksheetTemplate

    template = WorksheetTemplate.model_validate(
        {"images": [{"url": "/api/uploads/worksheet-templates/panda.png", "role": "mascot"}]}
    )
    html = render_html(sample_document("KS1"), template=template)
    assert 'src="/api/uploads/worksheet-templates/panda.png"' in html
    assert "http://server:" not in html, "a container-only address must never reach a browser"


def test_the_pdf_renderer_is_told_where_to_resolve_them(tmp_path: Path, monkeypatch: Any) -> None:
    """And the base reaches WeasyPrint, or the PDF silently loses the picture."""
    seen: dict[str, Any] = {}

    def fake(html: str, *, base_url: str | None = None) -> bytes:
        seen["base_url"] = base_url
        return b"%PDF-1.7\n"

    monkeypatch.setattr("app.core.render.pdf.html_to_pdf", fake)
    cache = PdfCache(tmp_path / "render")
    cache.render("k", "<html></html>", base_url="http://server:5002")
    assert seen["base_url"] == "http://server:5002"


def test_a_mascot_does_not_cover_the_key_stage_and_subject() -> None:
    """The first thing a teacher checks is which sheet this is (#262).

    The mascot used to be absolutely positioned in the top right corner — the corner the
    curriculum pill occupies — so a school that uploaded one watched it swallow the year group,
    key stage and subject. At the key stages that draw a mascot slot it goes in the slot.
    """
    from app.core.render.template import WorksheetTemplate

    template = WorksheetTemplate.model_validate(
        {"images": [{"url": "/api/uploads/panda.png", "role": "mascot", "alt": "Panda"}]}
    )
    html = render_html(sample_document("KS1"), template=template)
    assert "mascot-art" in html, "the slot the design keeps for it"
    assert 'class="head-mascot"' not in html, "one mascot, not two"
    assert "curriculum-pill" in html


def test_where_there_is_no_slot_it_sits_in_the_header_row() -> None:
    """Past KS2 the key skills list takes the title block corner, so the mascot goes in the
    header row instead — in the flow, after the pill, where it cannot cover anything."""
    from app.core.render.template import WorksheetTemplate

    template = WorksheetTemplate.model_validate(
        {"images": [{"url": "/api/uploads/panda.png", "role": "mascot"}]}
    )
    html = render_html(sample_document("KS4"), template=template)
    assert 'class="head-mascot"' in html
    # The pill it used to sit on top of is still there, and now ahead of it in the row.
    assert html.index("curriculum-pill") < html.index('class="head-mascot"')


def test_the_mascot_is_never_positioned_over_the_page() -> None:
    """The whole bug was one `position: absolute`; no mascot rule may bring it back."""
    html = render_html(sample_document("KS1"))
    styles = html.split("</style>")[0]
    for rule in (".head-mascot", ".mascot-art"):
        body = styles.split(rule, 1)[1].split("}", 1)[0]
        assert "absolute" not in body, f"{rule} must stay in the flow"


def test_a_sheet_without_a_mascot_has_none() -> None:
    html = render_html(sample_document("KS4"))
    assert 'class="head-mascot"' not in html
    assert 'class="mascot-art"' not in html


# --- the blocks a school placed are the sheet (#263) ---------------------------------------------


def _template(*blocks: Any, images: list[dict[str, Any]] | None = None) -> Any:
    from app.core.render.template import WorksheetTemplate

    return WorksheetTemplate.model_validate(
        {
            "blocks": [b if isinstance(b, dict) else {"kind": b} for b in blocks],
            "images": images or [],
        }
    )


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("code", sample_key_stages())
def test_the_page_count_is_the_printed_file_s_own(code: str, tmp_path: Path) -> None:
    """#298: the preview shows HTML, so the count beside it has to come from the printed file.

    A browser lays this markup out as one continuous strip — it applies ``@page`` and the break
    rules only when printing — so the preview cannot paginate itself, and a count taken from the
    strip's height is a guess. This is the assertion that makes the number worth showing: what
    the renderer says matches the pages the PDF actually has.
    """
    from pypdf import PdfReader

    document = sample_document(code)
    html, pages = render_html_and_count(document, answers=False, theme="colourful")
    assert pages is not None and pages >= 1

    path, _ = render_pdf(PdfCache(tmp_path), document, answers=False, theme="colourful")
    assert pages == len(PdfReader(str(path)).pages), f"{code}: the count is not the PDF's"
    assert html.startswith("<!") or html.lstrip().startswith("<")


def test_a_host_that_cannot_print_says_nothing_about_pages(monkeypatch: Any) -> None:
    """HTML renders everywhere, PDFs need Pango, and the count is only a label on a preview —
    so a host without the libraries answers ``None`` rather than breaking the preview (#298)."""
    from app.core.render import pdf as pdf_module

    def missing() -> Any:
        raise pdf_module.RenderUnavailableError("no Pango here")

    monkeypatch.setattr(pdf_module, "_weasyprint", missing)
    assert page_count("<html><body>hello</body></html>") is None


def test_the_count_is_dropped_rather_than_raised(monkeypatch: Any) -> None:
    """Anything else going wrong in the layout is the same story: no number, same preview."""
    from app.core.render import pdf as pdf_module

    class Boom:
        def HTML(self, **_: Any) -> Any:
            raise ValueError("bad css")

    monkeypatch.setattr(pdf_module, "_weasyprint", lambda: Boom())
    assert page_count("<html><body>hello</body></html>") is None


def test_the_preview_reports_the_pages_it_came_to(tmp_path: Path) -> None:
    """#298: the template builder frames the sample sheet, so the sheet count comes with it."""
    settings = make_settings(features_enabled="worksheet-builder", media_dir=tmp_path)
    with TestClient(create_app(settings)) as client:
        res = client.post(
            "/tools/worksheet-builder/preview",
            json={"keyStage": "KS2", "template": {"blocks": [{"kind": "short-questions"}]}},
            headers={**HEADERS, **USER},
        )
        assert res.status_code == 200, res.text[:200]
        body = res.json()
        assert "<html" in body["html"].lower()
        # Present either way: a number where this host can print, ``None`` where it cannot.
        assert "pages" in body
        if pdf_available():
            assert isinstance(body["pages"], int) and body["pages"] >= 1
        else:
            assert body["pages"] is None


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("code", sample_key_stages())
def test_two_panels_in_a_row_are_the_same_height(code: str) -> None:
    """#300: a short section beside a long one left a ragged hole down the side of the sheet.

    Asserted on the laid-out boxes rather than on the markup, because this is a question about
    what the page does with them: the grid used to give each panel its own content's height, and
    nothing in the HTML says whether it still does.
    """
    import weasyprint

    html = render_html(sample_document(code), answers=False, theme="colourful")

    def panels(page: Any) -> list[Any]:
        found: list[Any] = []

        def walk(box: Any) -> None:
            element = getattr(box, "element", None)
            classes = (element is not None and element.get("class")) or ""
            if box.element_tag == "section" and "panel" in classes:
                found.append(box)
            for child in getattr(box, "children", ()):
                walk(child)

        walk(page._page_box)
        return found

    for number, page in enumerate(weasyprint.HTML(string=html).render().pages, 1):
        rows: dict[int, list[Any]] = {}
        for box in panels(page):
            # Panels that start at the same height are in the same row; rounded because a border
            # or a shadow can leave two tops a fraction of a point apart.
            rows.setdefault(round(box.position_y / 4), []).append(box)
        for top, boxes in sorted(rows.items()):
            heights = [round(box.border_height()) for box in boxes]
            assert max(heights) - min(heights) <= 1, (
                f"{code} page {number}, row at y={top * 4}: panel heights {heights}"
            )


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("columns", [1, 2, None])
@pytest.mark.parametrize("code", sample_key_stages())
def test_nothing_on_the_sheet_stands_outside_the_page(code: str, columns: int | None) -> None:
    """#322: whole blocks printed off the right-hand edge of the paper, at one column and at two.

    A grid item's automatic minimum is its *content's* minimum, so one wide thing inside a panel
    — a long unbroken term, an inline maths SVG — grew its track past the page and took the sheet
    with it. Measured on the KS3 sample before the fix: panels 1276px wide on a 794px page and
    372 boxes outside it. `minmax(0, 1fr)` gives the track a zero minimum instead.

    Asserted on the laid-out boxes rather than the markup, because overflow is a thing the layout
    does and nothing in the HTML says whether it happens.
    """
    import weasyprint

    from app.core.render.template import WorksheetTemplate

    template = (
        WorksheetTemplate.model_validate({"layout": {"columns": columns}})
        if columns is not None
        else None
    )
    html = render_html(sample_document(code), answers=False, theme="colourful", template=template)

    def boxes(page: Any) -> list[Any]:
        found: list[Any] = []

        def walk(box: Any) -> None:
            found.append(box)
            for child in getattr(box, "children", ()):
                walk(child)

        walk(page._page_box)
        return found

    for number, page in enumerate(weasyprint.HTML(string=html).render().pages, 1):
        for box in boxes(page):
            try:
                width, height = box.border_width(), box.border_height()
            except (AttributeError, TypeError):
                continue
            if width <= 0 or height <= 0:
                continue
            # A point of slack: a border can round a hair past the edge without printing badly.
            where = f"{code}/{columns} p{number}: {box.element_tag}"
            assert box.position_x >= -1, f"{where} stands off the left edge"
            assert box.position_x + width <= page.width + 1, (
                f"{where} runs {box.position_x + width - page.width:.0f}px past the right edge"
            )


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("code", sample_key_stages())
def test_no_page_is_left_mostly_blank(code: str) -> None:
    """#372: a sheet opened with its header and then printed nothing for the rest of the page.

    A panel carried `break-inside: avoid`, so one that would not fit in what was left of a page
    moved to the next page whole — and the page it came from printed blank below the header. The
    worksheet a teacher reported had an empty first page and a half-empty third.

    This measures the ink: the lowest piece of text or artwork on each page, against the foot of
    the text area. The last page of a sheet is allowed to be short — that is where the work ends.
    Every page before it has to be used.
    """
    import weasyprint

    html = render_html(sample_document(code), answers=False, theme="colourful")
    pages = weasyprint.HTML(string=html).render().pages

    def lowest_ink(page_box: Any, foot: float) -> float:
        best = 0.0

        def walk(box: Any) -> None:
            nonlocal best
            name = type(box).__name__
            if name in ("TextBox", "InlineReplacedBox", "ReplacedBox", "BlockReplacedBox"):
                bottom = box.position_y + box.height
                drawn = (getattr(box, "text", "") or "").strip() or "Replaced" in name
                # The running footer sits at the page foot by design; it is not content.
                if drawn and bottom < foot:
                    best = max(best, bottom)
            for child in getattr(box, "children", ()) or ():
                walk(child)

        walk(page_box)
        return best

    for number, page in enumerate(pages[:-1], 1):
        foot = page.height - 55
        blank = foot - lowest_ink(page._page_box, foot)
        assert blank < page.height / 3, (
            f"{code} page {number} of {len(pages)}: {round(blank)}px of the page "
            f"({round(100 * blank / page.height)}%) printed blank below the last line"
        )


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("columns", [1, 2, None])
@pytest.mark.parametrize("code", sample_key_stages())
def test_no_panel_prints_as_an_empty_bordered_strip(code: str, columns: int | None) -> None:
    """#322: a panel whose content ended at the foot of a page left its padding and border alone
    at the top of the next one — a tinted, bordered strip with nothing inside it.

    #372 changed how that is prevented. It used to be `break-inside: avoid` on the panel, which
    cured the strip and caused something worse: a panel that merely started low down moved to the
    next page entire and left the rest of its own page blank — a sheet that opened with a header
    and then nothing. Panels break again, and the strip is kept harmless by `box-decoration-break:
    slice`, which draws the border once around the whole panel instead of closing it off on each
    fragment.

    So a childless fragment may still occur where a panel's content ends exactly on the page
    boundary. What matters is whether it prints as a *strip*: with `slice` it is a 1px hairline,
    where `clone` made it a 9px bordered box. This allows the hairline and still fails anything
    a reader would see as an empty box.
    """
    import weasyprint

    from app.core.render.template import WorksheetTemplate

    template = (
        WorksheetTemplate.model_validate({"layout": {"columns": columns}})
        if columns is not None
        else None
    )
    html = render_html(sample_document(code), answers=False, theme="colourful", template=template)

    def empty_panels(box: Any, found: list[Any]) -> list[Any]:
        element = getattr(box, "element", None)
        classes = (element is not None and element.get("class")) or ""
        children = list(getattr(box, "children", ()))
        if box.element_tag == "section" and "panel" in classes and not children:
            found.append(box)
        for child in children:
            empty_panels(child, found)
        return found

    for number, page in enumerate(weasyprint.HTML(string=html).render().pages, 1):
        empties = empty_panels(page._page_box, [])
        strips = [box for box in empties if box.border_height() > 2]
        assert not strips, (
            f"{code}/{columns} page {number}: "
            f"{len(strips)} panel fragment(s) printed as an empty bordered strip "
            f"({[round(box.border_height()) for box in strips]}px tall)"
        )


#: A one-circle SVG, inline so the layout is the same wherever the tests run.
_MASCOT_SVG = (
    "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdC"
    "b3g9IjAgMCAxMCAxMCI+PGNpcmNsZSBjeD0iNSIgY3k9IjUiIHI9IjUiLz48L3N2Zz4="
)
MASCOT = {"url": _MASCOT_SVG, "alt": "School mascot", "role": "mascot"}


def _template_with_mascot(position: str) -> Any:
    from app.core.render.template import WorksheetTemplate

    return WorksheetTemplate.model_validate(
        {"show": {"mascot": True, "mascotPosition": position}, "images": [MASCOT]}
    )


@pytest.mark.parametrize("position", ["top-left", "top-right", "bottom-left", "bottom-right"])
def test_the_mascot_sits_in_the_corner_it_was_given(position: str) -> None:
    """#291: it could not be placed, and where it landed it could run into what was beside it.

    Asserted on the element that carries the mascot, not on the document: the stylesheet is
    inlined and names all four corners in its selectors, so searching the whole page says yes to
    every position whatever the markup does. The first version of this test did exactly that, and
    passed while the two top corners rendered identically.
    """
    html = render_html(
        sample_document("KS1"),
        answers=False,
        theme="colourful",
        template=_template_with_mascot(position),
    )
    body = html.split("</style>")[-1]
    corners = re.findall(r'<(?:aside|img|div)[^>]*data-corner="([a-z-]+)"', body)
    assert corners == [position], f"{position}: the markup says {corners}"


def test_each_corner_renders_a_different_sheet() -> None:
    """The question the test above cannot ask alone: that the four corners are four, not two."""
    sheets = {
        position: render_html(
            sample_document("KS1"),
            answers=False,
            theme="colourful",
            template=_template_with_mascot(position),
        ).split("</style>")[-1]
        for position in ("top-left", "top-right", "bottom-left", "bottom-right")
    }
    assert len(set(sheets.values())) == 4, "two corners render the same sheet"


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("code", ["KS1", "KS4"])
@pytest.mark.parametrize("position", ["top-left", "top-right", "bottom-left", "bottom-right"])
def test_the_mascot_never_lands_on_anything(code: str, position: str) -> None:
    """Checked where it is hardest: KS1 has the biggest mascot and the most panels, KS4 the
    densest text. Every corner is a place in the flow, so this is the property that proves it."""
    import weasyprint

    html = render_html(
        sample_document(code),
        answers=False,
        theme="colourful",
        template=_template_with_mascot(position),
    )

    def boxes(page: Any) -> tuple[list[Any], list[Any]]:
        mascots: list[Any] = []
        panels: list[Any] = []

        def walk(box: Any) -> None:
            element = getattr(box, "element", None)
            classes = (element is not None and element.get("class")) or ""
            if "mascot" in classes and box.element_tag == "img":
                mascots.append(box)
            elif box.element_tag == "section" and "panel" in classes:
                panels.append(box)
            for child in getattr(box, "children", ()):
                walk(child)

        walk(page._page_box)
        return mascots, panels

    def overlaps(a: Any, b: Any) -> bool:
        return (
            a.position_x < b.position_x + b.width
            and b.position_x < a.position_x + a.width
            and a.position_y < b.position_y + b.height
            and b.position_y < a.position_y + a.height
        )

    seen = 0
    for number, page in enumerate(weasyprint.HTML(string=html).render().pages, 1):
        mascots, panels = boxes(page)
        seen += len(mascots)
        for mascot in mascots:
            for panel in panels:
                assert not overlaps(mascot, panel), (
                    f"{code} {position}: the mascot covers a panel on page {number}"
                )
    assert seen == 1, f"{code} {position}: expected the mascot once, saw it {seen} times"


def test_the_preview_shows_what_was_placed_and_nothing_else() -> None:
    """The builder's live preview used to show the whole key-stage sheet whatever was arranged,
    so the first thing a teacher saw was a sheet they had not built."""
    from app.tools.worksheet_builder.samples import sample_for

    document = sample_for("KS3", _template("title", "short-questions", "well-done"))
    html = render_html(document, template=_template("title", "short-questions", "well-done"))
    kinds = _blocks_in(html)

    assert kinds == ["short-questions", "well-done"], "what was placed, in order"
    assert "Recall" not in html and "Interpret" not in html, "the key stage's own sections are gone"
    # KS3 has no well done panel of its own; placing one is what puts it there (#264). The earlier
    # version of this looked for the string in the whole page, which the stylesheet satisfies.
    assert 'data-block="well-done"' in html


def test_adding_a_block_adds_a_panel_to_the_preview() -> None:
    from app.tools.worksheet_builder.samples import sample_for

    def panels(*blocks: str) -> list[str]:
        template = _template(*blocks)
        return _blocks_in(render_html(sample_for("KS3", template), template=template))

    assert panels("short-questions") == ["short-questions"]
    assert panels("short-questions", "word-problem") == ["short-questions", "word-problem"]


def test_a_block_placed_twice_prints_twice_with_its_own_heading() -> None:
    from app.tools.worksheet_builder.samples import sample_for

    template = _template(
        {"id": "warm-up", "kind": "short-questions", "title": "Warm up"},
        {"id": "now-try", "kind": "short-questions", "title": "Now try these"},
    )
    html = render_html(sample_for("KS3", template), template=template)

    assert _blocks_in(html) == ["short-questions", "short-questions"]
    assert "Warm up" in html and "Now try these" in html


def test_a_pinned_picture_prints_in_one_panel() -> None:
    """The bug a teacher saw: one upload, pinned to Short Questions, printed in every panel that
    classified as short questions (#263)."""
    from app.tools.worksheet_builder.samples import sample_for

    template = _template(
        {"id": "warm-up", "kind": "short-questions", "title": "Warm up"},
        {"id": "now-try", "kind": "short-questions", "title": "Now try these"},
        {"id": "think", "kind": "short-questions", "title": "Think"},
        images=[{"url": "/api/uploads/star.png", "alt": "A star", "blockId": "now-try"}],
    )
    html = render_html(sample_for("KS3", template), template=template)

    assert html.count('src="/api/uploads/star.png"') == 1
    # And in the panel it was given to, not whichever came first.
    panel = html.split("Now try these")[0]
    assert panel.rfind("/api/uploads/star.png") > panel.rfind("Warm up")


def test_a_sheet_rendered_without_a_template_is_untouched() -> None:
    """Every worksheet generated for a learner with no school template takes this path."""
    kinds = _blocks_in(render_html(sample_document("KS3")))
    assert len(kinds) >= 4, f"the key stage's own sections still print: {kinds}"


def test_placing_a_panel_the_key_stage_leaves_out_puts_it_on_the_sheet() -> None:
    """A KS3 sheet has no well done panel by default. A teacher who drags one onto the layout has
    said they want one here, and watching it do nothing is how the control looks broken (#264)."""
    from app.tools.worksheet_builder.samples import sample_for

    template = _template("short-questions", "well-done", "self-assessment", "tip", "challenge")
    kinds = _blocks_in(render_html(sample_for("KS3", template), template=template))

    for furniture in ("well-done", "self-assessment", "tip", "challenge"):
        assert furniture in kinds, f"{furniture} was placed and should print"


def test_the_key_stage_still_decides_when_nobody_arranged_anything() -> None:
    kinds = _blocks_in(render_html(sample_document("KS3")))
    assert "well-done" not in kinds, "KS3 has no well done panel of its own"
    assert "self-assessment" in kinds


def test_a_school_can_rename_the_panels_too() -> None:
    from app.tools.worksheet_builder.samples import sample_for

    template = _template(
        "short-questions",
        {"id": "wd", "kind": "well-done", "title": "Great work!"},
        {"id": "tip", "kind": "tip", "title": "Remember"},
    )
    html = render_html(sample_for("KS3", template), template=template)
    assert "Great work!" in html and "Remember" in html
    assert "Well done!" not in html


def test_each_panel_is_headed_with_the_block_that_made_it() -> None:
    """A teacher reading the sheet has to be able to tell which row of the layout made which
    panel (#264). *Stretch*, *Next steps* and *How did you find this worksheet?* gave them no
    way to: three blocks were placed and none of the three headings said so."""
    from app.tools.worksheet_builder.samples import sample_for

    template = _template("short-questions", "challenge", "tip", "self-assessment", "well-done")
    html = render_html(sample_for("KS3", template), template=template)
    headings = re.findall(r"<h2>(.*?)</h2>", html, re.S)

    assert "Challenge Box" in headings
    assert "Tip / Hint Box" in headings
    assert "Feedback" in headings
    # A placed Challenge Box is a question panel, so the key stage's own word for it — *Stretch*
    # at KS3 — is what an un-arranged sheet is headed with instead, not a line under this one.
    assert "Stretch" not in headings
    # The feedback panel keeps its question as the line under the heading.
    assert "How did you find this worksheet?" in html


def test_the_key_stage_names_the_panels_when_nobody_arranged_the_sheet() -> None:
    html = render_html(sample_document("KS3"))
    headings = re.findall(r"<h2>(.*?)</h2>", html, re.S)
    assert "Stretch" in headings, "KS3 calls its challenge Stretch"
    assert "Challenge Box" not in headings


def test_the_tip_block_prints_a_tip_and_not_a_revision_checklist() -> None:
    """It is called Tip / Hint Box. It used to print *Next steps* — Skill Quest, past papers, the
    topic video — which is a list of what to do afterwards, not a hint."""
    from app.tools.worksheet_builder.samples import sample_for

    template = _template("short-questions", "tip")
    html = render_html(sample_for("KS3", template), template=template)

    assert 'data-block="tip"' in html
    assert "Practise more questions on this topic in Skill Quest" not in html
    assert "Energy is never made or lost" in html, "the sheet's own tip"


def test_the_panels_print_in_the_order_they_were_placed() -> None:
    from app.tools.worksheet_builder.samples import sample_for

    template = _template("short-questions", "self-assessment", "tip", "well-done")
    html = render_html(sample_for("KS3", template), template=template)
    foot = [k for k in _blocks_in(html) if k in ("self-assessment", "tip", "well-done")]
    assert foot == ["self-assessment", "tip", "well-done"]


# --- the activity brief and its stimulus (#385) -------------------------------------------------


def with_activity(**stimulus: Any) -> dict[str, Any]:
    doc = document()
    doc["activity"] = {
        "title": "Shape Detectives",
        "brief": "You are the shape detective. Read each clue and name the suspect.",
        "stimulus": {"kind": "none", "title": "", "words": [], "body": "", "rows": []} | stimulus,
    }
    return doc


def test_the_activity_brief_prints_above_the_questions() -> None:
    html = render_html(with_activity(), theme="colourful")
    assert 'data-block="activity-brief"' in html
    assert "You are the shape detective" in html
    # It is the instruction for the whole sheet, so it spans the page rather than one column.
    assert re.search(r'data-block="activity-brief"[^>]*data-span="full"', html)
    # It comes before the first question panel.
    assert html.index('data-block="activity-brief"') < html.index('class="questions"')


def test_a_sheet_with_no_activity_prints_no_brief() -> None:
    """Every sheet generated before #385, and every sheet a school arranged itself (#263)."""
    html = render_html(document(), theme="colourful")
    assert 'data-block="activity-brief"' not in html
    assert 'data-block="activity-stimulus"' not in html


def test_a_word_bank_prints_as_pills_and_a_table_as_a_table() -> None:
    bank = render_html(
        with_activity(kind="word_bank", title="Suspect line-up", words=["circle", "triangle"]),
        theme="colourful",
    )
    assert 'data-kind="word_bank"' in bank
    assert 'class="word-bank"' in bank
    assert "<li>circle</li>" in bank and "<li>triangle</li>" in bank
    assert "Suspect line-up" in bank

    data = render_html(
        with_activity(
            kind="table", title="Shapes we found", rows=["Shape | How many", "Circle | 4"]
        ),
        theme="colourful",
    )
    assert 'class="stimulus-table"' in data
    # The first row is the header, as the schema says.
    assert "<th>Shape</th>" in data and "<th>How many</th>" in data
    assert "<td>Circle</td>" in data and "<th>Circle</th>" not in data


def test_a_stimulus_of_kind_none_prints_nothing() -> None:
    """The brief still prints; an activity that needs nothing to work from gets no empty box."""
    html = render_html(with_activity(kind="none"), theme="colourful")
    assert 'data-block="activity-brief"' in html
    assert 'data-block="activity-stimulus"' not in html


def test_an_empty_stimulus_of_a_real_kind_prints_no_empty_box() -> None:
    """A word bank with no words, or a table with no rows, is a tinted box with nothing in it."""
    for empty in ({"kind": "word_bank"}, {"kind": "table"}, {"kind": "text"}):
        html = render_html(with_activity(**empty), theme="colourful")
        assert 'class="word-bank"' not in html
        assert 'class="stimulus-table"' not in html
        assert 'class="extract"' not in html


# --- #374: a two-column row that breaks across a page ------------------------------------------


def two_column_sheet() -> dict[str, Any]:
    """A KS1 sheet whose second panel starts low on a page and runs over it.

    Three panels of mixed length with figures in the middle one: what the render matrix was
    generating when it found the defect.
    """
    shapes = ["square", "circle", "triangle", "pentagon", "hexagon", "octagon"]

    def question(prefix: str, n: int, *, figure: bool, marks: int = 1) -> dict[str, Any]:
        item: dict[str, Any] = {
            "id": f"{prefix}{n}",
            "type": "short",
            "stem": f"How many corners does shape {n} have?",
            "latex": False,
            "answer": str(n),
            "marks": marks,
            "difficulty": "foundation",
            "solution": [],
            "topicRef": 1,
        }
        if figure:
            item["figure"] = {"kind": "shape", "name": shapes[n % len(shapes)]}
        return item

    return {
        **document(),
        "sections": [
            {
                "id": "A",
                "title": "Multiple Choice",
                "instruction": "Tick the correct answer.",
                "questions": [
                    {
                        **question("m", n, figure=True),
                        "type": "multiple-choice",
                        "options": ["Square", "Circle", "Triangle", "Hexagon"],
                        "correctIndex": 0,
                        "answer": "Square",
                    }
                    for n in range(1, 6)
                ],
            },
            {
                "id": "B",
                "title": "Short Questions",
                "instruction": "Write your answer.",
                "questions": [question("s", n, figure=n % 2 == 1) for n in range(1, 5)],
            },
            {
                "id": "C",
                "title": "Word Problem",
                "instruction": "Read and answer.",
                "questions": [question("w", n, figure=False, marks=3) for n in (1, 2)],
            },
        ],
        "meta": {**document()["meta"], "keyStage": "KS1", "yearGroup": "Year 1"},
    }


@pytest.mark.pdf
@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint's native libraries are not installed")
@pytest.mark.parametrize("columns", [1, 2, None])
@pytest.mark.parametrize("theme", ["colourful", "printer_friendly"])
def test_a_row_breaking_across_a_page_leaves_no_empty_tinted_panel(
    columns: int | None, theme: str
) -> None:
    """#374: two panels side by side, the row breaks, and one panel's box is left behind empty.

    The panel's content all moved to the next page and the box stayed, because WeasyPrint sizes
    a grid row from the full content height and then fragments the items out of it. Measured at
    988px on this sheet — taller than the page it printed on. `.sections` is one column now, so
    there is no row for a panel to be stranded in.
    """
    import weasyprint

    from app.core.render.template import WorksheetTemplate

    template = (
        WorksheetTemplate.model_validate({"sections": {"columns": columns}}) if columns else None
    )
    html = render_html(two_column_sheet(), template=template, theme=theme, answers=False)

    empties: list[tuple[int, str, int]] = []
    for number, page in enumerate(weasyprint.HTML(string=html).render().pages, 1):

        def walk(box: Any, number: int = number) -> None:
            element = getattr(box, "element", None)
            if element is not None and box.element_tag == "section":
                classes = element.get("class") or ""
                children = list(getattr(box, "children", ()) or ())
                if "panel" in classes and not children and box.border_height() > 2:
                    empties.append(
                        (number, element.get("data-block") or "?", round(box.border_height()))
                    )
            for child in getattr(box, "children", ()) or ():
                walk(child)

        walk(page._page_box)

    assert not empties, f"{theme}/{columns}: empty tinted panel(s) printed — " + ", ".join(
        f"page {n}: {kind} {h}px" for n, kind, h in empties
    )
