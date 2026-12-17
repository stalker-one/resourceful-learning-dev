"""Difficulty spread and mark totals against what the request asked for."""

from __future__ import annotations

from collections import Counter
from collections.abc import Mapping, Sequence

from app.core.pipeline.types import Finding, Item


def difficulty_distribution(
    items: Sequence[Item], expected: Mapping[str, int] | None, *, tolerance: int = 1
) -> list[Finding]:
    """``expected`` maps difficulty → count (e.g. ``{"easy": 3, "medium": 4, "hard": 3}``)."""
    if not expected:
        return []
    wanted_levels = {level.lower() for level in expected}
    actual = Counter((item.difficulty or "").lower() for item in items)
    findings: list[Finding] = []
    for level, wanted in expected.items():
        got = actual.get(level.lower(), 0)
        if abs(got - wanted) > tolerance:
            findings.append(
                Finding(
                    severity="advisory",
                    code="DIFFICULTY_SPREAD",
                    message=f"expected about {wanted} {level} item(s), got {got}",
                    validator="distribution",
                )
            )
    unknown = [item.ref for item in items if (item.difficulty or "").lower() not in wanted_levels]
    if unknown:
        findings.append(
            Finding(
                severity="advisory",
                code="DIFFICULTY_UNKNOWN",
                message=f"{len(unknown)} item(s) have a difficulty outside {sorted(expected)}",
                item_ref=unknown[0],
                validator="distribution",
            )
        )
    return findings


def marks_total(items: Sequence[Item], expected_total: int | None) -> list[Finding]:
    findings: list[Finding] = [
        Finding(
            severity="blocking",
            code="MARKS_INVALID",
            message="marks must be a positive number",
            item_ref=item.ref,
            validator="distribution",
        )
        for item in items
        if item.marks is not None and item.marks <= 0
    ]
    if expected_total is not None:
        total = sum(item.marks or 0 for item in items)
        if total != expected_total:
            findings.append(
                Finding(
                    severity="blocking",
                    code="MARKS_TOTAL",
                    message=f"marks add up to {total}, expected {expected_total}",
                    validator="distribution",
                )
            )
    return findings
