"""Looking at the picture before printing it (#402).

Scoring compares *words*: what we asked for against the title, caption or file name a library
happened to give its picture. That catches a photograph of a beach offered for a question about
coins, and it is wrong about everything a title does not say. A file called "Two coins" might be
a Roman denarius; "Human tooth" might be a toothbrush on a shelf beside one.

So the chosen picture is shown to the model, with what the question asked for, and the model is
asked the only question that matters: is this a picture of that? A no sends the resolver to the
next candidate, and when the shortlist is exhausted the picture is generated instead.

The check fails **open**. If the model is unavailable, times out or answers something that is
neither yes nor no, the picture is kept. A verifier that cannot be reached must cost us the
verification, never the picture — the alternative is a sheet that loses all its illustrations
because a quota ran out.
"""

from __future__ import annotations

import asyncio
import logging

log = logging.getLogger(__name__)

#: Asked for one word so the answer is cheap and unambiguous. The negative is spelled out
#: because a model told only to confirm will confirm.
PROMPT = (
    "You are checking a picture for a school worksheet.\n"
    "The question needs a picture of: {subject}\n\n"
    "Look at the image. Does it clearly show that, so a child would recognise it?\n"
    'Answer with one word: "yes" or "no".\n'
    'Answer "no" if it shows something else, if the subject is only incidental, '
    "if it is a page of text, a chart, a logo, a map, or a diagram so technical that a "
    "primary child would not recognise the subject in it."
)
#: Vector pictures are not sent: the vision model reads pixels, and an SVG from an open library
#: is a drawing of the thing it is filed as far more reliably than a photograph is.
SKIPPED_TYPES = ("image/svg+xml",)


class GeminiPictureCheck:
    """Asks the model whether the picture shows what the question asked for."""

    def __init__(self, model: str, client: object | None = None) -> None:
        self._model = model
        self._client = client

    async def shows(self, blob: bytes, mime: str, subject: str) -> bool:
        """True when the picture may be printed. Never raises, and never refuses on error."""
        if self._client is None or not blob or not subject.strip():
            return True
        if (mime or "").lower() in SKIPPED_TYPES:
            return True
        try:
            answer = await asyncio.to_thread(self._ask, blob, mime or "image/jpeg", subject)
        except Exception as exc:
            # Failing open on purpose: see the module docstring.
            log.info("picture check unavailable", extra={"reason": type(exc).__name__})
            return True
        if answer is None:
            return True
        if not answer:
            log.info("picture refused by the check", extra={"subject": subject[:80]})
        return answer

    def _ask(self, blob: bytes, mime: str, subject: str) -> bool | None:
        """One vision call. None where the answer was neither yes nor no."""
        from google.genai import types

        response = self._client.models.generate_content(  # type: ignore[union-attr]
            model=self._model,
            contents=[
                types.Part.from_bytes(data=blob, mime_type=mime),
                PROMPT.format(subject=subject.strip()),
            ],
        )
        return read_answer(getattr(response, "text", None))


def read_answer(text: str | None) -> bool | None:
    """The model's one word as a decision, or None when it did not give one.

    Read from the front rather than searched for anywhere in the reply: a model that explains
    itself tends to lead with the verdict, and "no, this is a photograph of a yes-and-no chart"
    must not be read as agreement because the word "yes" appears in it.
    """
    head = (text or "").strip().lower().lstrip("*_-\"' ")
    if head.startswith("yes"):
        return True
    if head.startswith("no"):
        return False
    return None


__all__ = ["PROMPT", "SKIPPED_TYPES", "GeminiPictureCheck", "read_answer"]
