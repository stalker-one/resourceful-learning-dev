"""The picture a generated piece is recognised by (#984).

A worksheet in a list and a deck in a grid both need to look like what they are about. They had
a line-art glyph on a flat colour, chosen in the browser from words in the title — which told a
learner nothing and made a page of twelve maths decks a wall of blue.

This asks the image model for one bright illustration **per topic**, and the same topic reuses it:
the key is a hash of the subject and the style, so two teachers who both want Year 4 fractions get
one picture and one generation. That is the whole cost story — per topic, not per piece.

It is deliberately *not* the worksheet figure path:

* **The style is the opposite.** A figure has to survive a nine-year-old school printer in black
  and white, so it asks for one plain object on white. A cover is looked at on a screen, so it
  wants colour, depth and something filling the frame.
* **It does not refuse diagram words.** A figure for "Reading bar charts" is dishonest — the model
  cannot put the right bars on it — but a *cover* for that topic is fine, because nobody answers
  a question from it.
* **No words in the picture.** A title baked into an image cannot be corrected, translated, or
  read by a screen reader, and the card already has the title next to it.
"""

from __future__ import annotations

from pathlib import Path

from app.core.render.imagery.generated import GeneratedSource

#: Covers are a wider phrase than a figure's noun: "fractions of amounts, Year 4" is a subject.
MAX_COVER_SUBJECT = 180

COVER_STYLE = (
    # The no-text rule goes first and is said three ways, because once politely at the end of a
    # paragraph is not enough: the first real covers came back with the topic lettered across the
    # top and stray digits scattered through them. A title baked into an image cannot be
    # corrected, translated or read aloud, it is unreadable at the size a panel actually shows,
    # and the card already has the title printed next to it.
    "ABSOLUTELY NO TEXT OF ANY KIND IN THE IMAGE. No words, no letters, no numbers, no digits, "
    "no captions, no titles, no labels, no signs, no writing on any object, no watermark, no "
    "logo. The image must be purely pictorial. "
    "A bright, friendly illustration for the cover of a children's learning resource. "
    "Rich saturated colour, soft rounded shapes, clean vector style with gentle depth. "
    # The panel is a wide, short strip and crops to the middle, so a centred subject floating in
    # empty background loses most of itself. Fill the frame.
    "The subject fills the frame edge to edge, large and close, with no empty margins and no "
    "large areas of plain background. Cheerful and inviting. "
    "No border. No people's faces. Nothing frightening."
)


def cover_subject(topic: str, subject: str = "") -> str:
    """What to ask for: the topic, and the school subject when it adds something.

    "Fractions" alone is ambiguous to an image model in a way "Fractions, a maths topic" is not,
    and the subject is the cheapest disambiguation there is.
    """
    topic = (topic or "").strip()
    subject = (subject or "").strip()
    if not topic:
        return subject
    if not subject or subject.lower() in topic.lower():
        return topic
    return f"{topic}, a {subject} topic"


def build_cover_source(settings: object, client: object | None) -> GeneratedSource | None:
    """The cover generator for this deployment, or None where there is no model to ask."""
    if client is None:
        return None
    return GeneratedSource(
        Path(getattr(settings, "media_dir", "media")),
        getattr(settings, "gemini_model_image", "gemini-2.5-flash-image"),
        client=client,
        style=COVER_STYLE,
        folder="covers",
        refuse_diagrams=False,
        max_subject=MAX_COVER_SUBJECT,
    )


__all__ = ["COVER_STYLE", "MAX_COVER_SUBJECT", "build_cover_source", "cover_subject"]
