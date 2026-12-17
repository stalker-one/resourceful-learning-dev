"""Multiple-choice sanity: at least two distinct options and exactly one marked correct."""

from __future__ import annotations

from collections.abc import Sequence

from app.core.pipeline.types import Finding, Item


def mcq_options(items: Sequence[Item], *, min_options: int = 2) -> list[Finding]:
    findings: list[Finding] = []
    for item in items:
        if item.options is None:
            continue
        options = [o.strip() for o in item.options]
        if len(options) < min_options or any(not o for o in options):
            findings.append(
                _f(item, "MCQ_OPTIONS", f"needs at least {min_options} non-empty options")
            )
        if len({o.lower() for o in options}) != len(options):
            findings.append(_f(item, "MCQ_DUPLICATE_OPTION", "two options are the same"))
        if item.correct_index is None or not 0 <= item.correct_index < len(options):
            findings.append(_f(item, "MCQ_NO_CORRECT", "exactly one option must be marked correct"))
        elif item.answer and options[item.correct_index].lower() != item.answer.strip().lower():
            findings.append(
                _f(item, "MCQ_ANSWER_MISMATCH", "the declared answer is not the correct option")
            )
    return findings


def _f(item: Item, code: str, message: str) -> Finding:
    return Finding(
        severity="blocking", code=code, message=message, item_ref=item.ref, validator="mcq"
    )
