"""``flashcards`` contract: a deck of recall cards for one curriculum topic (#129).

The curriculum arrives as **labels**, the same way ``skill-quest-quiz`` receives them. The cards
are written for the content a school has actually uploaded, which lives in the admin Content
Manager (MongoDB) — so the server walks Topic → Unit → Subject → Grade → KeyStage itself and sends
the names. There is nothing in the Postgres mirror to resolve those ids against.

A card is not a question. There are no options and nothing is marked: the learner turns it over
and says whether they knew it. What the generator owes us is a front worth recalling from, a back
short enough to check yourself against in a second, and — where the front asks the learner to look
at something — the picture that makes it answerable.
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.core.schemas.question import CamelModel
from app.core.schemas.visual import QuestionVisual

Band = Literal["foundation", "mixed", "higher"]

#: What a deck is for. The brief's packs are "key terms", "exam questions", "formulae", "revision"
#: — this is that list, as something the generator can be told.
Style = Literal["mixed", "definitions", "recall", "formulae", "vocabulary"]

CARDS_PER_DECK = 12
"""What a deck holds by default. The brief says 6-12 for primary and 10-20 for secondary; twelve
sits in both, and the learner can ask for more."""

MIN_CARDS = 4
MAX_CARDS = 30

#: A front longer than this is a paragraph, and a paragraph is not a flashcard.
MAX_FRONT = 160
#: A back longer than this cannot be checked against in the second before you turn the card back.
MAX_BACK = 400
#: One bullet of the explanation under the answer (#1037). A bullet, not a paragraph: a child
#: who has just turned a card over will read three short lines and will not read a wall.
MAX_BULLET = 110
#: How many of those. Three is the most a KS1 learner will take in; the prompt asks for fewer
#: still at the younger key stages.
MAX_BULLETS = 3


class DeckLabels(CamelModel):
    """Where the topic sits, in the words the admin curriculum uses.

    Defined here rather than imported from ``skill_quest_quiz``: tools do not reach into each
    other, and a shared shape that two tools are free to diverge on is worth eight lines of
    repetition.
    """

    key_stage: str = Field(min_length=1, max_length=16)
    year_group: str = Field(default="", max_length=48)
    subject: str = Field(min_length=1, max_length=64)
    unit: str = Field(default="", max_length=160)
    #: Empty when the deck covers a whole unit rather than one topic inside it (#1020).
    topic: str = Field(default="", max_length=160)

    @field_validator("key_stage", "subject", "topic", mode="before")
    @classmethod
    def _said(cls, value: object) -> str:
        return str(value or "").strip()


    @model_validator(mode="after")
    def _has_subject_matter(self) -> DeckLabels:
        """A topic, or a unit, or there is nothing to write cards about (#1020).

        `topic` stopped being required when a deck could cover a whole unit. Without this, a
        request carrying neither would reach the model as "write twelve cards on", and the model
        would cheerfully invent a subject.
        """
        if not self.topic.strip() and not self.unit.strip():
            raise ValueError("a deck needs a topic or a unit")
        return self


class DeckInput(CamelModel):
    """One batch of cards for one topic."""

    labels: DeckLabels
    #: The Resource Hub topic id, when the caller has one (#1002).
    #:
    #: The engine is sent *names* and not ids on purpose (#937) — it writes against the words, and
    #: a renamed unit should change the cards. But the seeded pool is keyed by id, because names
    #: are not stable enough to file a thousand topics under. Optional, so a caller without one
    #: still gets a generated deck and simply never reaches the pool.
    topic_id: int | None = None
    #: The Resource Hub **unit** id, for a deck covering a whole unit (#1040).
    #:
    #: A separate field rather than reusing `topic_id` because the hub's units and topics are
    #: separate tables: unit 42 and topic 42 are different things, and filing both under one
    #: number would have a unit deck serving a topic deck's cards. The pool stores a `scope`
    #: beside the id for the same reason.
    unit_id: int | None = None
    count: int = Field(default=CARDS_PER_DECK, ge=MIN_CARDS, le=MAX_CARDS)
    difficulty: Band = "mixed"
    style: Style = "mixed"
    #: Fronts already in the server's pool, so a top-up does not write the same card again.
    avoid: list[str] = Field(default_factory=list, max_length=80)


class CardOption(CamelModel):
    """One answer tile on a card that is chosen rather than turned over (#1022).

    For a child still learning to read, a picture *is* the question: the reference shows *cap*,
    *cat* and *bat* as three tiles with drawings, not a line of text with an answer behind it.

    A tile's picture is one of two things, and never a third:

    - `icon`, a single emoji. Free, instant, and the only way to show a cap or a bat — the
      drawing renderer knows eight objects and a list of shapes, none of which is a cap.
    - `visual`, the same numeric drawing spec the card front uses, for when the renderer really
      can draw it: three counters, a cone, half a bar. Those are drawn exactly rather than
      approximated by a glyph.

    No generated artwork. Three pictures per card times twelve cards is a generation bill for
    something an emoji does well.
    """

    label: str
    #: Exactly one option on a card is correct; `service.validate` drops the lot if that is wrong.
    correct: bool = False
    #: A single emoji. Empty when the tile is words alone, which is fine.
    icon: str = ""
    visual: QuestionVisual | None = Field(
        default=None,
        description="Drawing instructions for this tile, when the renderer can draw it exactly. "
        "Numbers, never artwork.",
    )


class Flashcard(CamelModel):
    """One card. Front, back, and the picture if the front needs one.

    **No length limits on this model.** It is the response schema, and Gemini refuses a structured
    output schema carrying `minLength`, `maxLength` or `maxItems` — the whole call comes back 400,
    "the model rejected the request", with nothing to say which field did it. The sizes are asked
    for in the prompt and checked in `service.validate` instead, which is the same bargain
    `QuestionSet` makes about batch length.
    """

    id: str = ""
    front: str
    back: str
    #: A nudge for a learner who is stuck, shown before they turn the card over. Often empty.
    hint: str = ""
    #: Why the answer is the answer (#1037), as bullets rather than prose.
    #:
    #: `back` is what you check yourself against in a second; these are what you read once you
    #: have. Separate fields because they are read at different moments — and bullets rather than
    #: a paragraph because the first version of this shipped as prose and read as a wall of text
    #: on a card a seven-year-old had just turned over.
    #:
    #: Empty on every card generated before this existed, and the answer side is built to read
    #: well without it.
    detail: list[str] = Field(default_factory=list)
    #: A single emoji picturing the *answer* (#1037).
    #:
    #: The answer side needs a picture that means something. `visual` is the drawn spec and only
    #: a minority of cards have one; the subject emblem is a calculator on every maths card,
    #: which tells a learner nothing. An emoji costs nothing, needs no generation, and can show
    #: a cake, a thermometer or a volcano — which is what the explanation is usually talking
    #: about. Empty is fine and falls back to what was there before.
    icon: str = ""
    difficulty: Literal["foundation", "higher"] = "foundation"
    #: What to draw on the front, as numbers rather than artwork. See `app.core.schemas.visual`.
    visual: QuestionVisual | None = Field(
        default=None,
        description="Drawing instructions for a card whose front asks the learner to look at "
        "something. Never artwork: give the numbers and the browser draws them exactly.",
    )
    #: Answer tiles, for the youngest learners (#1022). Empty on every other card, and an empty
    #: list means the card behaves exactly as it always has: a front you turn over.
    options: list[CardOption] = Field(
        default_factory=list,
        description="Three answer tiles for an early-years card, one of them correct. Leave "
        "empty for a card the learner should turn over instead.",
    )
    tags: list[str] = Field(default_factory=list)

    @field_validator("front", "back", "hint", "icon", mode="before")
    @classmethod
    def _trimmed(cls, value: object) -> str:
        return str(value or "").strip()

    @field_validator("detail", mode="before")
    @classmethod
    def _bullets(cls, value: object) -> list[str]:
        """Trim the bullets to length and number, rather than failing the card over them (#1037).

        `front` and `back` are checked in `service.validate`, where being too long drops the
        card — right for them, wrong here. The explanation is optional decoration on a card that
        already works, so losing a good card to a long-winded bullet would be the worse outcome.

        A model that answers with a single string instead of a list is accepted and split on its
        sentences: a schema the model half-follows should not cost us the card either.
        """
        if isinstance(value, str):
            value = [part.strip() for part in value.replace(chr(10), ". ").split(". ")]
        if not isinstance(value, list):
            return []
        out: list[str] = []
        for item in value:
            text = str(item or "").strip().lstrip("-•*").strip()
            if text:
                out.append(text[:MAX_BULLET].rstrip())
        return out[:MAX_BULLETS]


class CardSet(CamelModel):
    """What the generator must return.

    Deliberately unbounded: a length limit on a nested array makes Gemini refuse the schema
    ("too many states for serving"), so the batch size is asked for in the prompt and checked in
    code instead — the same reason ``test-me`` and the quiz do it that way.
    """

    cards: list[Flashcard]


class DeckBatch(CamelModel):
    """The answer: what survived validation, and what it is called."""

    title: str
    cards: list[Flashcard]
    requested: int
    kept: int
    model: str
    prompt_version: str
    #: The generated cover for this topic (#994). A key, not a URL: the engine's media volume is
    #: not the one the browser is served from, so the server fetches it once and stores it where
    #: it already serves assets. None whenever generation was off or did not work, and the deck
    #: falls back to the drawn motif.
    cover_key: str | None = None


class CatalogueDeck(CamelModel):
    """One pre-built deck in the seeded pool (#1009).

    Deliberately not a deck: no cards. It is enough to draw a card on a shelf and to ask for the
    real thing, which goes through `/generate` and comes straight out of the pool.
    """

    topic_id: int
    key_stage: str = ""
    year_group: str = ""
    subject: str = ""
    unit: str = ""
    topic: str = ""
    cards: int = 0
    cover_key: str | None = None


class CataloguePage(CamelModel):
    """A shelf of pre-built decks, already shuffled."""

    decks: list[CatalogueDeck] = Field(default_factory=list)


__all__ = [
    "CARDS_PER_DECK",
    "MAX_BACK",
    "MAX_CARDS",
    "MAX_FRONT",
    "MIN_CARDS",
    "Band",
    "CardOption",
    "CardSet",
    "CatalogueDeck",
    "CataloguePage",
    "DeckBatch",
    "DeckInput",
    "DeckLabels",
    "Flashcard",
    "Style",
]
