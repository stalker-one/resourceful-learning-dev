"""Reading-age heuristic per key stage: mean sentence and word length of the stems.

Not a readability formula with false precision — a guard against a KS1 worksheet written like an
A-level paper. Advisory only; the LLM critic and the author make the call.
"""

from __future__ import annotations

import re
from collections.abc import Sequence

from app.core.pipeline.types import Finding, Item

# (max mean words per sentence, max mean characters per word) that reads comfortably per stage.
_LIMITS: dict[str, tuple[float, float]] = {
    "KS1": (9.0, 4.6),
    "KS2": (14.0, 5.0),
    "KS3": (20.0, 5.6),
    "KS4": (26.0, 6.2),
    "KS5": (32.0, 6.8),
}

_SENTENCE = re.compile(r"[.!?]+")
_WORD = re.compile(r"[A-Za-z']+")


def reading_age(items: Sequence[Item], key_stage: str | None) -> list[Finding]:
    limits = _LIMITS.get((key_stage or "").upper())
    if limits is None:
        return []
    max_sentence, max_word = limits
    findings: list[Finding] = []
    for item in items:
        words = _WORD.findall(item.stem)
        if len(words) < 6:
            continue
        sentences = max(1, len([s for s in _SENTENCE.split(item.stem) if s.strip()]))
        mean_sentence = len(words) / sentences
        mean_word = sum(len(w) for w in words) / len(words)
        if mean_sentence > max_sentence * 1.5 or mean_word > max_word * 1.25:
            findings.append(
                Finding(
                    severity="advisory",
                    code="READING_AGE",
                    message=(
                        f"reads above {key_stage}: {mean_sentence:.0f} words/sentence, "
                        f"{mean_word:.1f} chars/word"
                    ),
                    item_ref=item.ref,
                    suggestion="shorter sentences and simpler words",
                    validator="reading_age",
                )
            )
    return findings
