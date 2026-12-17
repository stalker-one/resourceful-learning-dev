"""Key-stage design tokens (#192): the client's matrix as data, and the rules that pick a set.

The numbers themselves are asserted against the matrix in
``docs/design/2026-09-24-client/key-stage-matrix.jpg`` — if a token changes, this test is where
the change has to be argued for.
"""

from __future__ import annotations

import pytest

from app.core.render.key_stage import (
    KEY_STAGES,
    all_tokens,
    edge_for,
    key_stage_for_year,
    normalise_key_stage,
    tokens_for,
)


def test_every_key_stage_has_a_set_and_the_ranges_are_sane() -> None:
    sets = all_tokens()
    assert tuple(sets) == KEY_STAGES
    for code, tokens in sets.items():
        assert tokens.key_stage == code
        low, high = tokens.questions_per_page
        assert 0 < low <= high <= 15
        assert tokens.small_pt < tokens.body_pt < tokens.heading_pt
        assert tokens.instruction_words > 0 and tokens.challenge_label


def test_type_gets_smaller_and_pages_get_denser_with_age() -> None:
    order = ["EYFS", "KS1", "KS2", "KS3", "KS4"]
    sizes = [tokens_for(code).body_pt for code in order]
    assert sizes == sorted(sizes, reverse=True)
    assert sizes == [20, 18, 14.5, 12, 11]  # the matrix's font column

    highs = [tokens_for(code).questions_per_page[1] for code in order]
    assert highs == sorted(highs)
    # A Level is the exception the matrix makes: small type, few questions, long answers.
    assert tokens_for("KS5").body_pt == 10.5 and tokens_for("KS5").questions_per_page == (5, 10)


def test_the_matrix_rows_that_are_not_numbers() -> None:
    assert [tokens_for(c).feel for c in ("KS1", "KS2", "KS3", "KS4", "KS5")] == [
        "Playful",
        "Engaging",
        "Modern",
        "Exam-focused",
        "Academic",
    ]
    assert [tokens_for(c).visuals for c in ("KS1", "KS2", "KS3", "KS4", "KS5")] == [
        "heavy",
        "moderate",
        "selective",
        "functional",
        "minimal",
    ]
    assert [tokens_for(c).answer_space for c in ("KS1", "KS2", "KS3", "KS4")] == [
        "box-large",
        "box-generous",
        "lines-medium",
        "by-marks",
    ]
    assert [tokens_for(c).challenge_label for c in ("KS1", "KS2", "KS3", "KS4", "KS5")] == [
        "Star challenge",
        "Star challenge",
        "Stretch",
        "Exam challenge",
        "Extension",
    ]
    # Marks and mascots are age decisions too.
    assert tokens_for("KS1").show_mascot and not tokens_for("KS1").show_marks
    assert tokens_for("KS4").show_marks and not tokens_for("KS4").show_mascot
    assert tokens_for("KS1").is_primary and not tokens_for("KS3").is_primary


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        ("KS2", "KS2"),
        ("ks2", "KS2"),
        ("Key Stage 2", "KS2"),
        ("key-stage-2", "KS2"),
        ("GCSE", "KS4"),
        ("A Level", "KS5"),
        ("Sixth form", "KS5"),
        ("Reception", "EYFS"),
        ("", "KS3"),
        (None, "KS3"),
        ("Year 4", "KS3"),  # a year group is not a key stage; only key_stage_for_year reads it
    ],
)
def test_normalise_key_stage(given: str | None, expected: str) -> None:
    assert normalise_key_stage(given) == expected


def test_year_group_decides_when_it_disagrees() -> None:
    assert key_stage_for_year("Year 4") == "KS2"
    assert key_stage_for_year("Y10") == "KS4"
    assert key_stage_for_year("Reception") == "EYFS"
    assert key_stage_for_year("GCSE") == "KS4"
    assert key_stage_for_year("") is None
    # The child in front of the sheet wins over a mislabelled key stage.
    assert tokens_for("KS4", "Year 4").key_stage == "KS2"
    assert tokens_for("KS3", "").key_stage == "KS3"
    assert tokens_for("nonsense", "nonsense").key_stage == "KS3"


def test_css_variables_and_derived_sizes() -> None:
    ks1, gcse = tokens_for("KS1"), tokens_for("KS4")
    variables = ks1.css_variables()
    assert variables["--ks-body"] == "18pt" and variables["--ks-answer-box"] == "20mm"
    assert ks1.css().startswith(":root {") and "--ks-line-height: 1.6;" in ks1.css()

    # Primary gets the same box whatever the marks; GCSE gets ruled lines by marks.
    assert ks1.answer_height_mm(1) == ks1.answer_height_mm(4) == 20
    assert gcse.answer_height_mm(3) > gcse.answer_height_mm(1)

    assert ks1.target_questions() == 6 and gcse.target_questions() == 12
    assert gcse.target_questions(2) == 24


def test_every_panel_colour_has_a_border_to_print_instead() -> None:
    """A panel is a border now, not a fill (#593), so every tint needs an edge beside it."""
    for key_stage, tokens in all_tokens().items():
        variables = tokens.css_variables()
        for index, tint in enumerate(tokens.panel_tints):
            edge = variables.get(f"--ks-edge-{index}")
            assert edge, f"{key_stage} tint {index} ({tint}) has no border colour"
            # The neutral fallback means a palette entry nobody mapped: the section would print
            # in the same grey as every other box and stop being a section.
            assert edge != "#cbd5e1", f"{key_stage} tint {index} ({tint}) fell back to grey"
            assert edge.lower() != tint.lower(), f"{key_stage} tint {index} is its own border"


def test_an_unknown_tint_falls_back_rather_than_vanishing() -> None:
    assert edge_for("#123456") == "#cbd5e1"
    assert edge_for(" #EFF6FF ") == "#2f6bb3"
