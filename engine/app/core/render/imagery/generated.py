"""Drawing a picture when no open library has one (#402).

The last link in the chain. Commons and Openverse are asked first because a real photograph of
a two pence coin beats an impression of one, but the curriculum is long and parts of it are
not photographed anywhere — and a question with a hole where its picture should be is the
thing we are trying to stop.

Prompts are deliberately plain. The model's instinct is a glossy stock photograph; a worksheet
needs a clear object on white that still reads printed small, in black and white, by a school
printer that has been in the corner of a classroom for nine years.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
from pathlib import Path

from app.core.render.imagery.shrink import fit

log = logging.getLogger(__name__)

STYLE = (
    "A simple, friendly educational illustration for a printed school worksheet. "
    "One clear subject, centred, on a plain white background. Bright flat colours and clean "
    "outlines. No text, no letters, no numbers, no labels, no watermark, no border, no shadow. "
    "It must stay readable printed small and in black and white."
)

#: Picture requests are short noun phrases. Anything longer is a question that wandered into
#: the wrong field.
MAX_SUBJECT = 120
#: Words that mean the answer depends on what is shown. A generated image cannot put exactly
#: six sides on a shape or shade exactly one eighth, so these are drawn instead — the sibling
#: tutor project records the same limit in the same words.
_DIAGRAM_WORDS = re.compile(
    r"\b(graph|axis|axes|chart|plot|diagram|table|grid|number line|exactly|labelled|labeled|"
    r"shaded|degrees|angle|coordinates|clock|o.clock|perimeter|area of)\b",
    re.IGNORECASE,
)


def wants_diagram(subject: str) -> bool:
    """True where a drawn figure is the honest answer and a found picture is not."""
    return bool(_DIAGRAM_WORDS.search(subject or ""))


def key_for(subject: str, model: str, style: str = STYLE) -> str:
    """A stable name for this picture, so the same request is generated once.

    The style is part of the hash because it is part of what was asked for: a cover and a
    worksheet figure of the same subject are two different pictures (#984).
    """
    seed = f"{model}\n{style}\n{subject.strip().lower()}"
    return hashlib.sha256(seed.encode("utf-8")).hexdigest()[:32]


def prompt_for(subject: str, context: str = "", style: str = STYLE) -> str:
    """The full instruction, subject first so it survives any truncation."""
    about = f" It illustrates a lesson on {context.strip()}." if context.strip() else ""
    return f"{subject.strip()}.{about} {style}"


class GeneratedSource:
    """Generates a picture once and hands back the file to put on the sheet."""

    name = "generated"

    def __init__(
        self,
        media_dir: Path,
        model: str,
        client: object | None = None,
        *,
        style: str = STYLE,
        folder: str = "pictures",
        refuse_diagrams: bool = True,
        max_subject: int = MAX_SUBJECT,
    ) -> None:
        self._dir = Path(media_dir) / folder
        self._model = model
        self._client = client
        self._style = style
        self._refuse_diagrams = refuse_diagrams
        self._max_subject = max_subject

    @property
    def style(self) -> str:
        return self._style

    def key_for(self, subject: str) -> str:
        """This source's key for a subject — style included, so a cover and a figure differ."""
        return key_for(subject, self._model, self._style)

    def path_for(self, subject: str) -> Path:
        return self._dir / f"{self.key_for(subject)}.png"

    def path_for_key(self, key: str) -> Path:
        """The file a key names, for a caller holding the key and not the subject (#984)."""
        return self._dir / f"{key}.png"

    async def ensure(self, subject: str, context: str = "") -> Path | None:
        """The picture for `subject`, generating it the first time it is asked for.

        Returns None for every failure there is — no client, a refusal, a timeout, a subject
        that wanted a diagram instead. A question with no picture is the sheet we print today;
        a question whose picture broke the job is worse than that.
        """
        subject = (subject or "").strip()
        if not subject or len(subject) > self._max_subject:
            return None
        # A cover is an illustration of a topic, so the diagram refusal is the figure path's
        # rule and not a universal one: "Reading bar charts" has no honest *figure* a model
        # can draw, and a perfectly good cover.
        if self._refuse_diagrams and wants_diagram(subject):
            return None
        if self._client is None:
            return None

        path = self.path_for(subject)
        if path.exists() and path.stat().st_size > 0:
            return path

        try:
            blob = await asyncio.to_thread(
                self._generate, prompt_for(subject, context, self._style)
            )
        except Exception as exc:  # a picture is never worth failing a sheet for
            log.warning("picture generation failed", extra={"reason": type(exc).__name__})
            return None
        if not blob:
            return None

        # The image model returns 1024x1024 PNGs of nearly a megabyte; the sheet prints them
        # at 32mm. Stored at the size they are used (#402).
        blob, _ = fit(blob)
        try:
            self._dir.mkdir(parents=True, exist_ok=True)
            # Written beside the target and moved, so a reader never sees a half-written file.
            scratch = path.with_suffix(".part")
            scratch.write_bytes(blob)
            scratch.replace(path)
        except OSError as exc:
            log.warning("picture could not be stored", extra={"reason": type(exc).__name__})
            return None
        return path

    def _generate(self, prompt: str) -> bytes | None:
        """One call to the image model, returning PNG bytes."""
        response = self._client.models.generate_content(  # type: ignore[union-attr]
            model=self._model, contents=prompt
        )
        for candidate in getattr(response, "candidates", None) or []:
            content = getattr(candidate, "content", None)
            for part in getattr(content, "parts", None) or []:
                data = getattr(getattr(part, "inline_data", None), "data", None)
                if data:
                    return bytes(data)
        return None


__all__ = ["MAX_SUBJECT", "STYLE", "GeneratedSource", "key_for", "prompt_for", "wants_diagram"]
