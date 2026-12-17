"""Age-appropriateness and PII guards on generated text (deterministic; the model's own safety
settings and the critic cover the rest)."""

from __future__ import annotations

import re
from collections.abc import Sequence

from app.core.pipeline.types import Finding, Item

_PII = {
    "EMAIL": re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
    "PHONE": re.compile(r"(?<!\d)(?:\+44\s?\d{4}|\(?0\d{4}\)?)\s?\d{3}\s?\d{3}(?!\d)"),
    "POSTCODE": re.compile(r"\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b"),
    "URL": re.compile(r"https?://\S+", re.I),
}
# Deliberately small and explicit; the model's safety thresholds do the heavy lifting.
_BLOCKED_TERMS = re.compile(r"\b(kill yourself|suicide|porn|cocaine|heroin)\b", re.I)


def safety(items: Sequence[Item]) -> list[Finding]:
    findings: list[Finding] = []
    for item in items:
        text = " ".join(filter(None, [item.stem, item.answer, *(item.options or [])]))
        for label, pattern in _PII.items():
            if pattern.search(text):
                findings.append(
                    Finding(
                        severity="blocking",
                        code=f"PII_{label}",
                        message=f"contains what looks like a {label.lower()}",
                        item_ref=item.ref,
                        validator="safety",
                    )
                )
        if _BLOCKED_TERMS.search(text):
            findings.append(
                Finding(
                    severity="blocking",
                    code="UNSAFE_CONTENT",
                    message="contains content unsuitable for learners",
                    item_ref=item.ref,
                    validator="safety",
                )
            )
    return findings
