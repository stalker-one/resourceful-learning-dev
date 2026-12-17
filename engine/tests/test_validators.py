"""Shared validators on crafted bad drafts: each must be caught, good ones must pass."""

from __future__ import annotations

import pytest

from app.core.llm import FakeProvider, LlmService
from app.core.pipeline import Item
from app.core.pipeline.types import Finding
from app.core.validators import (
    critic,
    difficulty_distribution,
    marks_total,
    maths_answers,
    mcq_options,
    near_duplicates,
    reading_age,
    safety,
)
from app.core.validators.critic import _weigh
from app.core.validators.maths import MathsParseError, verify


def item(ref: str, stem: str, **kw: object) -> Item:
    return Item(ref=ref, stem=stem, **kw)  # type: ignore[arg-type]


# --- maths ---------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("expression", "declared", "ok"),
    [
        ("3/4 of 24", "18", None),  # words are not maths: unverified, not wrong
        ("3/4 * 24", "18", True),
        ("3/4 * 24", "19", False),
        ("2^3 + 1", "9", True),
        ("(1/3) + (1/6)", "1/2", True),
        ("(1/3) + (1/6)", "0.5", True),
        ("sqrt(16)", "4", True),
        ("x^2 - 5x + 6 = 0", "x = 2 or x = 3", True),
        ("x^2 - 5x + 6 = 0", "x = 2, x = 3", True),
        ("x^2 - 5x + 6 = 0", "x = 2", False),  # a root is missing
        ("2x + 3 = 11", "4", True),
        ("2x + 3 = 11", "x = 5", False),
        ("(x + 1)^2", "x^2 + 2x + 1", True),
        ("(x + 1)^2", "x^2 + 2x + 2", False),
        ("1000 * 1.05^2", "1102.5", True),
        ("22/7", "3.142857", True),  # within tolerance
        ("22/7", "3.14", True),
        ("3546", "The second school, with 3,546 pupils, has more.", True),
        ("3546", "The second school, with 3,456 pupils, has more.", False),
        ("22/7", "3.15", False),
        ("12 cm * 3", "36 cm", True),
        ("12 cm * 3", "36 m", False),  # unit mismatch
        ("\\frac{3}{4} \\times 24", "18", True),
    ],
)
def test_verify_handles_arithmetic_algebra_equations_units_and_latex(
    expression: str, declared: str, ok: bool | None
) -> None:
    if ok is None:
        with pytest.raises(MathsParseError):
            verify(expression, declared)
    else:
        assert verify(expression, declared).ok is ok


def test_maths_answers_findings() -> None:
    items = [
        item("q1", "Work out 3/4 of 24", answer="18", extra={"expression": "3/4 * 24"}),
        item("q2", "Solve x^2 - 5x + 6 = 0", answer="x = 2", extra={"expression": "x^2-5x+6=0"}),
        item("q3", "Explain why", answer="because", extra={"expression": "why?"}),
        item("q4", "Not maths", answer="Paris"),
    ]
    findings = maths_answers(items)
    assert [(f.item_ref, f.code, f.severity) for f in findings] == [
        ("q2", "MATHS_WRONG_ANSWER", "blocking"),
        ("q3", "MATHS_UNVERIFIED", "advisory"),
    ]
    assert findings[0].suggestion == "answer should be x = 2 or x = 3"


# --- structural checks -------------------------------------------------------------------------


def test_mcq_options_rules() -> None:
    good = item(
        "a", "Capital of France?", options=["Paris", "Rome"], correct_index=0, answer="Paris"
    )
    no_correct = item("b", "?", options=["x", "y"])
    dupes = item("c", "?", options=["x", "X"], correct_index=0)
    mismatch = item("d", "?", options=["x", "y"], correct_index=1, answer="x")
    too_few = item("e", "?", options=["only"], correct_index=0)
    codes = [f.code for f in mcq_options([good, no_correct, dupes, mismatch, too_few])]
    assert codes == [
        "MCQ_NO_CORRECT",
        "MCQ_DUPLICATE_OPTION",
        "MCQ_ANSWER_MISMATCH",
        "MCQ_OPTIONS",
    ]


def test_near_duplicates_catches_rewordings_only() -> None:
    items = [
        item("q1", "Find 3/4 of 24."),
        item("q2", "Find 3/4 of 24"),
        item("q3", "Work out three quarters of 24."),
        item("q4", "Find 2/5 of 45."),
    ]
    findings = near_duplicates(items)
    assert [(f.item_ref, f.code) for f in findings] == [("q2", "DUPLICATE_STEM")]
    assert "q1" in findings[0].message
    # Same wording, different numbers: different questions.
    assert (
        near_duplicates(
            [
                item("q1", "What is the value of the digit 8 in 3,681,204?"),
                item("q2", "What is the value of the digit 3 in 3,681,204?"),
                item("q3", "Solve x^2 - 7x + 12 = 0"),
                item("q4", "Solve x^2 + 2x - 15 = 0"),
            ]
        )
        == []
    )


def test_distribution_and_marks() -> None:
    items = [
        item("q1", "a", difficulty="easy", marks=1),
        item("q2", "b", difficulty="hard", marks=2),
        item("q3", "c", difficulty="odd", marks=0),
    ]
    spread = difficulty_distribution(items, {"easy": 1, "medium": 2, "hard": 0})
    assert sorted(f.code for f in spread) == ["DIFFICULTY_SPREAD", "DIFFICULTY_UNKNOWN"]
    assert all(f.severity == "advisory" for f in spread)
    marks = marks_total(items, expected_total=5)
    assert [(f.code, f.item_ref) for f in marks] == [("MARKS_INVALID", "q3"), ("MARKS_TOTAL", None)]
    assert marks_total(items[:2], expected_total=3) == []


def test_reading_age_flags_only_text_above_the_stage() -> None:
    simple = item("q1", "Add 3 and 4. Write the total in the box.")
    heavy = item(
        "q2",
        "Notwithstanding the aforementioned considerations, calculate the approximate "
        "circumference of the circle utilising the appropriate mathematical relationship.",
    )
    assert reading_age([simple, heavy], "KS1") == [
        f for f in reading_age([simple, heavy], "KS1") if f.item_ref == "q2"
    ]
    assert reading_age([simple], "KS5") == []
    assert reading_age([heavy], None) == []


def test_safety_catches_pii_and_unsafe_terms() -> None:
    items = [
        item("q1", "Email the teacher at mr.smith@school.org for help"),
        item("q2", "Call 01234 567 890 to book"),
        item("q3", "She lives at SW1A 1AA"),
        item("q4", "See https://example.org"),
        item("q5", "How to buy cocaine"),
        item("q6", "Find the area of a 3 cm by 4 cm rectangle"),
    ]
    codes = {f.item_ref: f.code for f in safety(items)}
    assert codes == {
        "q1": "PII_EMAIL",
        "q2": "PII_PHONE",
        "q3": "PII_POSTCODE",
        "q4": "PII_URL",
        "q5": "UNSAFE_CONTENT",
    }


# --- critic -------------------------------------------------------------------------------------


async def test_critic_maps_model_findings_to_item_refs() -> None:
    provider = FakeProvider().queue_json(
        {
            "findings": [
                {
                    "item_ref": "q2",
                    "severity": "blocking",
                    "code": "INACCURATE",
                    "message": "wrong",
                },
                {"item_ref": "nope", "severity": "advisory", "code": "UNCLEAR", "message": "vague"},
            ]
        }
    )
    llm = LlmService(provider)
    findings = await critic(
        llm,
        [item("q1", "one", answer="1"), item("q2", "two", options=["a", "b"], correct_index=1)],
        tool="example",
        topic="Cells",
        key_stage="KS3",
    )
    assert [(f.item_ref, f.code, f.severity) for f in findings] == [
        ("q2", "CRITIC_INACCURATE", "blocking"),
        (None, "CRITIC_UNCLEAR", "advisory"),
    ]
    assert provider.calls[0].purpose == "validate"
    prompt = provider.calls[0].messages[-1].content
    assert "[q2] two" in prompt and "B. b (correct)" in prompt
    assert await critic(llm, [], tool="example", topic="x") == []


def test_the_same_words_over_different_pictures_are_different_questions() -> None:
    """A KS1 fractions sheet is the same five words three times, and that is correct (#253).

    The picture is the question. Before this, every attempt at "Finding fractions of shapes" was
    rejected after two repair rounds, because the validator could only see the words.
    """
    shaded = lambda name, parts, n: {  # noqa: E731 - a fixture, not logic
        "kind": "shape",
        "name": name,
        "parts": parts,
        "shaded": n,
    }
    items = [
        item("q1", "What fraction is shaded?", extra={"figure": shaded("circle", 2, 1)}),
        item("q2", "What fraction is shaded?", extra={"figure": shaded("square", 4, 3)}),
        item("q3", "What fraction is shaded?", extra={"figure": shaded("circle", 4, 1)}),
    ]
    assert near_duplicates(items) == []


def test_the_same_words_over_the_same_picture_is_still_a_duplicate() -> None:
    """The exemption is for different pictures, not for having one."""
    same = {"kind": "shape", "name": "circle", "parts": 4, "shaded": 1}
    items = [
        item("q1", "What fraction is shaded?", extra={"figure": same}),
        item("q2", "What fraction is shaded?", extra={"figure": dict(same)}),
    ]
    assert [(f.item_ref, f.code) for f in near_duplicates(items)] == [("q2", "DUPLICATE_STEM")]


def test_a_picture_does_not_excuse_a_reworded_repeat() -> None:
    # One has a figure and one does not: still the same question asked twice.
    items = [
        item("q1", "Find 3/4 of 24."),
        item("q2", "Find 3/4 of 24"),
    ]
    assert [f.item_ref for f in near_duplicates(items)] == ["q2"]


async def test_the_critic_is_shown_the_picture() -> None:
    """A picture question read without its picture is being judged blind (#253).

    "What fraction is shaded?" is meaningless on its own, and the critic was calling perfectly
    good KS1 questions off-topic because the words were all it had.
    """
    provider = FakeProvider().queue_json({"findings": []})
    llm = LlmService(provider)
    await critic(
        llm,
        [
            item(
                "q1",
                "What fraction is shaded?",
                extra={"figure": {"kind": "shape", "name": "circle", "parts": 4, "shaded": 1}},
            ),
            item("q2", "Write one half as a fraction.", answer="1/2"),
        ],
        tool="example",
        topic="Finding fractions of shapes",
        key_stage="KS1",
    )
    prompt = provider.calls[0].messages[-1].content
    assert "picture: shape" in prompt
    assert "name=circle" in prompt and "parts=4" in prompt and "shaded=1" in prompt
    # A question without one says nothing, rather than inventing a picture.
    assert prompt.count("picture:") == 1


def _critic_findings(*specs: tuple[str, str, str]) -> list[Finding]:
    return [
        Finding(severity=sev, code=code, message="x", item_ref=ref, validator="critic")
        for ref, code, sev in specs
    ]


def test_one_tangential_question_does_not_cost_the_teacher_the_sheet() -> None:
    """Eleven good questions are worth more than a perfect twelve that never arrives (#255)."""
    weighed = _weigh(_critic_findings(("q5", "CRITIC_OFF_TOPIC", "blocking")), total=12)
    assert [f.severity for f in weighed] == ["advisory"]


def test_enough_off_topic_questions_are_the_sheet_s_problem() -> None:
    # 3 of 12 is a quarter: that is no longer one question drifting.
    weighed = _weigh(
        _critic_findings(
            ("q1", "CRITIC_OFF_TOPIC", "blocking"),
            ("q2", "CRITIC_OFF_TOPIC", "blocking"),
            ("q3", "CRITIC_UNCLEAR", "blocking"),
        ),
        total=12,
    )
    assert [f.severity for f in weighed] == ["blocking"] * 3


def test_a_short_sheet_tolerates_less() -> None:
    # It is a share, not a count: one of three is a third of the worksheet.
    assert [
        f.severity for f in _weigh(_critic_findings(("q1", "CRITIC_OFF_TOPIC", "blocking")), 3)
    ] == ["blocking"]
    # One of five is exactly the line, and ships.
    assert [
        f.severity for f in _weigh(_critic_findings(("q1", "CRITIC_OFF_TOPIC", "blocking")), 5)
    ] == ["advisory"]


def test_wrong_maths_always_blocks() -> None:
    """One wrong answer is one too many, whatever the length of the sheet."""
    weighed = _weigh(_critic_findings(("q5", "CRITIC_INACCURATE", "blocking")), total=40)
    assert [f.severity for f in weighed] == ["blocking"]

    # And it still blocks alongside a tolerated one, without dragging that one up with it.
    mixed = _weigh(
        _critic_findings(
            ("q1", "CRITIC_INACCURATE", "blocking"),
            ("q2", "CRITIC_OFF_TOPIC", "blocking"),
        ),
        total=20,
    )
    assert [(f.code, f.severity) for f in mixed] == [
        ("CRITIC_INACCURATE", "blocking"),
        ("CRITIC_OFF_TOPIC", "advisory"),
    ]


def test_a_complaint_about_the_whole_sheet_is_not_a_minority_of_it() -> None:
    # `item_ref` None means the critic was talking about the worksheet, not one question.
    weighed = _weigh(_critic_findings((None, "CRITIC_UNSUITABLE", "blocking")), total=12)  # type: ignore[arg-type]
    assert [f.severity for f in weighed] == ["blocking"]


def test_advisory_findings_are_left_alone() -> None:
    weighed = _weigh(_critic_findings(("q1", "CRITIC_UNCLEAR", "advisory")), total=12)
    assert [f.severity for f in weighed] == ["advisory"]
