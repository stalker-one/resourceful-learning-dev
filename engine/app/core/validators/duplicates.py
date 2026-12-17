"""Duplicate and near-duplicate stems (rapidfuzz token-set ratio), so a worksheet never asks the
same thing twice with different wording.

Wording alone does not make a duplicate. Two stems that share their wording but not their
*subject* are different questions and are left alone — and a question's subject is whatever it is
actually asking about:

- the numbers in it ("the digit 8 in 3,681,204" / "the digit 3 in 3,681,204")
- the picture it asks about ("What fraction is shaded?" over three different shapes)

The second one matters most at the key stages that lean hardest on pictures. Without it a KS1
fractions sheet is rejected every single time, because the picture *is* the question and the words
beside it are the same by design (#253)."""

from __future__ import annotations

import re
from collections.abc import Sequence
from typing import Any

from rapidfuzz import fuzz

from app.core.pipeline.types import Finding, Item

_NUMBERS = re.compile(r"[-+]?\d[\d,]*(?:\.\d+)?|[a-z]\^?\d?")


def _numbers(stem: str) -> tuple[str, ...]:
    return tuple(sorted(_NUMBERS.findall(stem)))


def _subject(item: Item, stem: str) -> tuple[Any, ...]:
    """What this question is about, beyond its wording: its numbers, and its picture."""
    figure = item.extra.get("figure")
    return (_numbers(stem), _stable(figure))


def _stable(value: Any) -> Any:
    """A hashable, order-independent view of a figure spec, so two can be compared."""
    if isinstance(value, dict):
        return tuple(sorted((key, _stable(inner)) for key, inner in value.items()))
    if isinstance(value, list):
        return tuple(_stable(inner) for inner in value)
    return value


def near_duplicates(items: Sequence[Item], *, threshold: float = 90.0) -> list[Finding]:
    findings: list[Finding] = []
    seen: list[tuple[str, str, tuple[Any, ...]]] = []
    for item in items:
        stem = " ".join(item.stem.lower().split())
        subject = _subject(item, stem)
        for ref, earlier, earlier_subject in seen:
            if subject != earlier_subject:
                continue
            score = float(fuzz.token_set_ratio(stem, earlier))
            if score >= threshold:
                findings.append(
                    Finding(
                        severity="blocking",
                        code="DUPLICATE_STEM",
                        message=f"too similar to {ref} ({score:.0f}%)",
                        item_ref=item.ref,
                        suggestion="replace with a different question on the same objective",
                        validator="duplicates",
                    )
                )
                break
        seen.append((item.ref, stem, subject))
    return findings
