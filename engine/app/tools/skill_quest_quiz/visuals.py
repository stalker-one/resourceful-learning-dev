"""The one picture check that only makes sense for multiple choice.

Everything general about a question's picture — what can be drawn, what counts as promising one,
and whether the drawing agrees with the answer — lives in `app.core.schemas.visual`, because a
flashcard front can promise a picture exactly as a quiz stem can. What is left here is the shape
that needs four options to mean anything: one picture per option.

The shared names are re-exported rather than imported past, so the quiz service still reads as
one contract.
"""

from __future__ import annotations

import re

from app.core.pipeline import Finding
from app.core.schemas.visual import (
    MAX_COUNT,
    MAX_GROUPS,
    MIN_GROUPS,
    QuestionVisual,
    RenderType,
    VisualObject,
    check_counting,
    check_groups,
    check_simple,
    demands_visual,
)


def _finding(ref: str, code: str, message: str) -> Finding:
    return Finding(
        severity="blocking",
        code=code,
        message=message,
        item_ref=ref,
        validator="skill-quest-quiz.visual",
    )


def check_option_counts(
    ref: str, stem: str, option_counts: list[int], options: list[str], correct_index: int | None
) -> list[Finding]:
    """Four pictures, one per option — "which picture shows exactly 6 circles?".

    The stem names a number; exactly one picture may show it, and that picture must be the one the
    key points at. Anything else is a question with no answer or with two.
    """
    if not option_counts:
        return []
    if len(option_counts) != len(options):
        return [
            _finding(ref, "OPTION_VISUALS_MALFORMED", "one picture per option, in the same order")
        ]
    if any(not 1 <= count <= MAX_COUNT for count in option_counts):
        return [_finding(ref, "VISUAL_EMPTY", "every option picture needs something to count")]
    if len(set(option_counts)) != len(option_counts):
        return [_finding(ref, "VISUAL_TIE", "two option pictures show the same thing")]

    wanted = re.search(r"\b(?:exactly\s+)?(\d{1,2})\b", stem or "")
    if not wanted:
        return [
            _finding(ref, "VISUAL_TARGET_MISSING", "the question does not say how many to find")
        ]
    target = int(wanted.group(1))
    if target not in option_counts:
        return [_finding(ref, "VISUAL_ANSWER_MISSING", f"no option picture shows {target}")]
    if correct_index is None or option_counts[correct_index] != target:
        return [
            _finding(
                ref,
                "VISUAL_ANSWER_MISMATCH",
                f"the picture showing {target} is not the one marked correct",
            )
        ]
    return []


__all__ = [
    "MAX_COUNT",
    "MAX_GROUPS",
    "MIN_GROUPS",
    "QuestionVisual",
    "RenderType",
    "VisualObject",
    "check_counting",
    "check_groups",
    "check_option_counts",
    "check_simple",
    "demands_visual",
]
