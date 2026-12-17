"""Telling "the model said nothing" from "the model said the word null".

Structured output has no way to leave a required string out. Asked for a `scaffold` on a
question that needs no sentence starter, Gemini has to put *something* there, and what it puts
is the word it would have used in JSON: `null`. That reached the page, so every question on a
Year 4 money sheet printed a small grey "null" under its stem, in the PDF and on screen alike.

The same applies to anything else free-text the model may have nothing to say about — a hint,
a caption, the subject of a picture. A `picture` of "null" is worse than a printed word: it
sends the image chain off to search nine libraries for it.

These are the spellings a model reaches for when it has nothing. They are only ever treated as
empty where the field is optional prose; a question's stem or answer is never passed through
here, because "None" is a legitimate answer to plenty of questions.
"""

from __future__ import annotations

#: Lowercased and stripped, the words that mean "I had nothing to put here".
#: The en and em dashes are deliberate, not a typo for a hyphen: a model writing a dash to
#: mean "nothing here" is as likely to reach for either of them.
PLACEHOLDERS = frozenset(
    {"null", "none", "nil", "n/a", "na", "undefined", "nan", "-", "--", "–", "—"}  # noqa: RUF001
)


def said(value: str | None) -> str:
    """`value` if the model actually said something, otherwise the empty string."""
    text = (value or "").strip()
    return "" if text.lower() in PLACEHOLDERS else text


def said_or_none(value: str | None) -> str | None:
    """As `said`, for the fields whose "nothing" is None rather than an empty string."""
    return said(value) or None


def all_said(values: list[str] | None) -> list[str]:
    """Every line the model actually wrote, in order, with the placeholders dropped."""
    return [kept for value in values or [] if (kept := said(value))]


__all__ = ["PLACEHOLDERS", "all_said", "said", "said_or_none"]
