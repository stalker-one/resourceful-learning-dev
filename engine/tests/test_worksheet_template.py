"""A school's worksheet template (#200): what it overrides, and what it leaves alone."""

from __future__ import annotations

import pytest

from app.core.render.key_stage import tokens_for
from app.core.render.template import DEFAULT_TEMPLATE, WorksheetTemplate, parse_template
from app.core.render.templates import PageMeta
from app.tools.worksheet_builder.render import pdf_key, render_html
from app.tools.worksheet_builder.samples import sample_document, sample_key_stages


def test_an_empty_template_changes_nothing() -> None:
    base = tokens_for("KS2")
    assert DEFAULT_TEMPLATE.apply(base) is base
    assert DEFAULT_TEMPLATE.css() == ""
    assert parse_template(None) is None


def test_it_overrides_only_what_it_names() -> None:
    template = parse_template(
        {
            "name": "Oakwood",
            "type": {"bodyPt": 13, "lineHeight": 1.7},
            "spacing": {"questionGapMm": 9},
            "show": {"marks": False, "mascot": True},
            "answers": {"space": "box-large", "boxMm": 18},
            "challengeLabel": "Push yourself",
            "sections": {"columns": 1, "panelTints": ["#fff5f5", "#f0fff4"]},
        }
    )
    assert template is not None
    base = tokens_for("KS3")
    out = template.apply(base)

    # Changed.
    assert out.body_pt == 13 and out.line_height == 1.7
    assert out.question_gap_mm == 9 and out.columns == 1
    assert out.show_marks is False and out.show_mascot is True
    assert out.answer_space == "box-large" and out.answer_box_mm == 18
    assert out.challenge_label == "Push yourself"
    assert out.panel_tints == ("#fff5f5", "#f0fff4")

    # Untouched: the key stage still decides everything the school said nothing about.
    assert out.key_stage == base.key_stage == "KS3"
    assert out.heading_pt == base.heading_pt
    assert out.questions_per_page == base.questions_per_page
    assert out.section_plan == base.section_plan
    assert out.instruction_words == base.instruction_words


def test_brand_and_page_margin_become_css() -> None:
    template = WorksheetTemplate.model_validate(
        {"brand": {"primary": "#7a1fa2", "ink": "#111111"}, "spacing": {"pageMarginMm": 20}}
    )
    css = template.css()
    assert "--accent: #7a1fa2;" in css and "--ink: #111111;" in css
    assert "@page { margin: 20mm; }" in css


def test_a_colour_has_to_look_like_a_colour() -> None:
    with pytest.raises(ValueError):
        WorksheetTemplate.model_validate({"brand": {"primary": "purple"}})
    with pytest.raises(ValueError):
        WorksheetTemplate.model_validate({"type": {"bodyPt": 400}})


def test_the_page_uses_the_school_name_and_numbering() -> None:
    template = WorksheetTemplate.model_validate(
        {
            "brand": {"name": "Oakwood Academy", "tagline": "Learning together"},
            "sections": {"numbering": "continuous"},
        }
    )
    page = PageMeta(title="x", key_stage="KS1", template=template)
    assert page.brand_name == "Oakwood Academy"
    assert page.brand_tagline == "Learning together"
    assert page.numbering == "continuous"  # KS1 would be per-panel without the template

    plain = PageMeta(title="x", key_stage="KS1")
    assert plain.brand_name == "Resourceful Learning"
    assert plain.numbering == "per-panel"
    assert PageMeta(title="x", key_stage="KS4").numbering == "continuous"


def test_a_school_template_reaches_the_rendered_sheet() -> None:
    document = sample_document("KS2")
    template = WorksheetTemplate.model_validate(
        {
            "brand": {"name": "Oakwood Academy", "primary": "#7a1fa2"},
            "type": {"bodyPt": 13},
            "show": {"marks": False},
            "challengeLabel": "Push yourself",
        }
    )

    plain = render_html(document, answers=False, theme="colourful")
    branded = render_html(document, answers=False, theme="colourful", template=template)

    assert "Oakwood Academy" in branded and "Oakwood Academy" not in plain
    assert "--accent: #7a1fa2;" in branded
    assert "--ks-body: 13pt;" in branded and "--ks-body: 14.5pt;" in plain
    assert 'class="marks"' in plain and 'class="marks"' not in branded
    assert "<h2>Push yourself</h2>" in branded


def test_two_schools_never_share_a_cached_pdf() -> None:
    document = sample_document("KS2")
    one = WorksheetTemplate.model_validate({"brand": {"primary": "#7a1fa2"}})
    two = WorksheetTemplate.model_validate({"brand": {"primary": "#2f6bb3"}})
    args = {"answers": False, "theme": "colourful", "hints": False}

    assert pdf_key(document, **args) != pdf_key(document, **args, template=one)
    assert pdf_key(document, **args, template=one) != pdf_key(document, **args, template=two)
    # The name is a label, not a layout: it must not split the cache.
    named = WorksheetTemplate.model_validate(
        {"name": "Another name", "brand": {"primary": "#7a1fa2"}}
    )
    assert pdf_key(document, **args, template=one) == pdf_key(document, **args, template=named)


def test_every_key_stage_has_a_sample_to_preview_against() -> None:
    assert sample_key_stages() == ["KS1", "KS2", "KS3", "KS4", "KS5"]
    # EYFS has no sample of its own and falls back to KS1; nonsense falls back to KS3.
    assert sample_document("EYFS")["meta"]["keyStage"] == "KS1"
    assert sample_document("not a key stage")["meta"]["keyStage"] == "KS3"
    for code in sample_key_stages():
        document = sample_document(code)
        assert document["sections"] and document["meta"]["questionCount"] > 0
