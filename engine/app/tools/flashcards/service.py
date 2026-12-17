"""``flashcards``: one model call for a deck of recall cards on a curriculum topic (#129).

Stateless, like the quiz tool and unlike ``test-me``: the deck pool belongs next to the learner's
progress and next to the curriculum it came from, both of which are Mongo on the server.

What it will not return: a card whose front gives away its own back, a card that repeats one
already in the deck, a card pitched above the key stage, or a card whose front asks the learner to
look at something that was never drawn. Nobody marks a flashcard, so a wrong one is not caught the
way a wrong quiz answer is — it is simply learned.
"""

from __future__ import annotations

import logging
import random
import re
from typing import Any

from app.core.errors import EngineError
from app.core.llm import CallOptions, LlmService, Message
from app.core.pipeline import Finding, Item
from app.core.schemas.visual import (
    check_counting,
    check_groups,
    check_simple,
    demands_visual,
)
from app.core.validators import near_duplicates, reading_age, safety
from app.tools.flashcards import prompts
from app.tools.flashcards.models import take_cards
from app.tools.flashcards.naming import strip_ordering
from app.tools.flashcards.schemas import (
    MAX_BACK,
    MAX_FRONT,
    CardSet,
    DeckBatch,
    DeckInput,
    Flashcard,
)

log = logging.getLogger(__name__)

KEY = "flashcards"
VERSION = "0.1.0"
PROMPT_VERSION = f"{prompts.NAME}@{prompts.VERSION}"


class DeckEmptyBatchError(EngineError):
    """Everything the model wrote was rejected. The server tells the learner to try again."""

    status_code = 422
    code = "FLASHCARDS_EMPTY_BATCH"


def items_of(cards: list[Flashcard]) -> list[Item]:
    """The shape the shared validators understand: the front is the stem, the back the answer."""
    return [
        Item(
            ref=card.id, stem=card.front, answer=card.back, difficulty=card.difficulty, kind="card"
        )
        for card in cards
    ]


def _finding(card: Flashcard, code: str, message: str) -> Finding:
    return Finding(
        severity="blocking",
        code=code,
        message=message,
        item_ref=card.id,
        validator=KEY,
    )


def _words(text: str) -> set[str]:
    """Content words, lowercased. Short ones are dropped: "the" on both sides proves nothing."""
    return {word for word in re.findall(r"[a-z']{4,}", text.casefold())}


def _gives_itself_away(card: Flashcard) -> bool:
    """Does the front already contain the back?

    Two ways it happens, and both are common. The obvious one is the back quoted inside the front
    ("What is photosynthesis — how plants make food?"). The subtler one is a front that is mostly
    the back's own words, which is the same failure wearing a question mark.
    """
    front, back = card.front.casefold(), card.back.casefold()
    if len(back) >= 8 and back.strip(" .") in front:
        return True
    back_words = _words(back)
    if len(back_words) < 3:
        # A one- or two-word back ("8", "mitochondria") cannot be judged this way: the front is
        # entitled to be about the thing it names.
        return False
    shared = back_words & _words(front)
    return len(shared) / len(back_words) > 0.7


def _shape(card: Flashcard) -> list[Finding]:
    """What makes this a card rather than a note.

    The lengths are checked here rather than on the model: a response schema carrying
    `maxLength` is one Gemini refuses outright, and a card that comes back too long is worth
    dropping on its own rather than losing the whole deck to a 400.
    """
    findings: list[Finding] = []
    if not card.front.strip():
        findings.append(_finding(card, "MISSING_FRONT", "a card needs something on the front"))
    if not card.back.strip():
        findings.append(_finding(card, "MISSING_BACK", "a card needs something on the back"))
    if len(card.front) > MAX_FRONT:
        findings.append(_finding(card, "FRONT_TOO_LONG", "a front this long is a paragraph"))
    if len(card.back) > MAX_BACK:
        findings.append(
            _finding(
                card, "BACK_TOO_LONG", "a back this long cannot be checked against in a second"
            )
        )
    if card.front.strip() and card.back.strip() and _gives_itself_away(card):
        findings.append(
            _finding(card, "ANSWER_IN_FRONT", "the front already says what the back says")
        )
    return findings


def _visual(card: Flashcard) -> list[Finding]:
    """A card that promises a picture must ship one, and the picture must give the back.

    The same rule as the quiz's, for the same reason: we hold the count, so we can work the answer
    out ourselves rather than taking the model's word for it.
    """
    if card.visual is None:
        if demands_visual(card.front):
            return [
                _finding(
                    card,
                    "MISSING_VISUAL",
                    "the front asks the learner to look at something that was never drawn",
                )
            ]
        return []
    if card.visual.render_type == "counting_objects":
        return check_counting(card.id, card.visual, card.back)
    if card.visual.render_type == "compare_groups":
        return check_groups(card.id, card.front, card.visual, card.back)
    return check_simple(card.id, card.visual)


def _already_written(cards: list[Flashcard], avoid: list[str]) -> list[Finding]:
    """A deck topped up twice should not come back with the same card twice."""
    seen = {" ".join(front.casefold().split()) for front in avoid}
    findings: list[Finding] = []
    for card in cards:
        front = " ".join(card.front.casefold().split())
        if front in seen:
            findings.append(_finding(card, "DUPLICATE_FRONT", "this card is already in the deck"))
        seen.add(front)
    return findings


def _options(card: Flashcard) -> list[Finding]:
    """Answer tiles are all-or-nothing (#1022).

    A card with two correct answers, or none, or one tile, is not a question — and because the
    tiles are optional, the repair is to drop them rather than to drop the card: what is left is
    an ordinary card you turn over, which is still a good card.
    """
    if not card.options:
        return []

    correct = [option for option in card.options if option.correct]
    broken = (
        len(card.options) < 2
        or len(card.options) > 4
        or len(correct) != 1
        or any(not option.label.strip() for option in card.options)
    )
    """
    Tiles a child cannot tell apart are not a question (#1118).

    The card rests on choosing a *picture*: cap, cat, bat. Where the only honest emoji for every
    tile is the same glyph — three coins, three banknotes — the learner sees one picture three
    times with the answer written under each, which asks nothing. A KS1 deck shipped exactly that
    as "Which coin is this?" over two orange dots and a gold one.

    Dropping the tiles rather than the card, as above: what is left is an ordinary card to turn
    over, which is still a good card.
    """
    icons = [option.icon.strip() for option in card.options if option.icon.strip()]
    if len(icons) > 1 and len(set(icons)) == 1:
        broken = True

    if broken:
        card.options = []
    return []


def validate(cards: list[Flashcard], *, key_stage: str, avoid: list[str]) -> list[Finding]:
    """The deterministic checks a card must pass before a learner revises from it."""
    items = items_of(cards)
    findings: list[Finding] = []
    findings += near_duplicates(items)
    findings += reading_age(items, key_stage)
    findings += safety(items)
    findings += _already_written(cards, avoid)
    for card in cards:
        findings += _shape(card)
        findings += _visual(card)
        findings += _options(card)
    return findings


def keep_valid(cards: list[Flashcard], findings: list[Finding]) -> list[Flashcard]:
    """Drops only what failed. A deck is a bag of cards, so one bad card is not a retry."""
    blocked = {f.item_ref for f in findings if f.is_blocking and f.item_ref}
    return [card for card in cards if card.id not in blocked]


def pool_key(request: DeckInput) -> tuple[str, int]:
    """Which pool this request reads from: ("topic", id) or ("unit", id) (#1040).

    A deck covering one topic and a deck covering its whole unit are different decks, and the
    hub numbers units and topics in separate tables — so the id alone does not say which was
    meant. The topic wins when both are given, because a request naming a topic is asking for
    that topic however much else it also names.
    """
    if request.topic_id is not None:
        return "topic", int(request.topic_id)
    return "unit", int(request.unit_id or 0)


def deck_title(topic: str, style: str, unit: str = "") -> str:
    """What the deck is called in the library.

    The topic, because that is what they picked — or the unit when they picked a whole one
    (#1020). "Revision" is the last resort, and a deck should almost never be called that.
    """
    topic = strip_ordering(topic) or strip_ordering(unit) or "Revision"
    if style == "formulae":
        return f"{topic} — formulae"
    if style in {"definitions", "vocabulary"}:
        return f"{topic} — key terms"
    return topic


async def _from_pool(session: Any, request: DeckInput) -> DeckBatch | None:
    """A deck straight out of the seeded pool, or None when the pool cannot fill this request.

    All or nothing on purpose. Half a deck from the pool and half from the model would cost a
    generation anyway and arrive slower than generating the lot, so a thin pool is simply not
    used — the seeder's job is to make pools that are not thin.
    """
    scope, pool_id = pool_key(request)
    cards, title, cover = await take_cards(
        session,
        scope=scope,
        topic_id=pool_id,
        year_group=request.labels.year_group,
        band=request.difficulty,
        style=request.style,
        prompt_version=PROMPT_VERSION,
        count=request.count,
        avoid=request.avoid,
    )
    if len(cards) < request.count:
        return None

    return DeckBatch(
        title=title or deck_title(request.labels.topic, request.style, request.labels.unit),
        cards=[Flashcard.model_validate(card) for card in cards],
        requested=request.count,
        kept=len(cards),
        model="pool",
        prompt_version=PROMPT_VERSION,
        cover_key=cover,
    )


async def build_deck(
    llm: LlmService, request: DeckInput, *, session: Any | None = None
) -> DeckBatch:
    """`count` cards for one topic — from the seeded pool where there is one, else generated.

    The pool (#1002) is what makes a seeded topic open instantly and for nothing. It is only
    consulted when the caller sent a topic id *and* there is a database session to read it with;
    without either, this is the stateless "turn a position into cards" function it has always
    been, and every existing caller keeps that behaviour.
    """
    labels = request.labels

    if session is not None and (request.topic_id is not None or request.unit_id is not None):
        pooled = await _from_pool(session, request)
        if pooled is not None:
            return pooled

    prompt = prompts.deck_prompt(
        count=request.count,
        topic=labels.topic,
        unit=labels.unit,
        subject=labels.subject,
        key_stage=labels.key_stage,
        year_group=labels.year_group,
        band=request.difficulty,
        style=request.style,
        avoid=request.avoid,
    )
    result = await llm.generate_structured(
        CardSet,
        [Message("system", prompts.SYSTEM), Message("user", prompt)],
        tool=KEY,
        options=CallOptions(temperature=0.7, tags={"prompt": PROMPT_VERSION}),
    )

    cards = result.value.cards
    for index, card in enumerate(cards):
        # Ids must be unique across batches so a pool can hold several; the model numbers from c1.
        card.id = f"fc-{random.randint(100000, 999999)}-{index}"  # noqa: S311

    findings = validate(cards, key_stage=labels.key_stage, avoid=request.avoid)
    kept = keep_valid(cards, findings)
    if not kept:
        log.warning(
            "every generated flashcard was rejected",
            extra={"topic": labels.topic, "codes": [f.code for f in findings]},
        )
        raise DeckEmptyBatchError("No card passed the checks for this topic")

    return DeckBatch(
        title=deck_title(labels.topic, request.style, labels.unit),
        cards=kept,
        requested=request.count,
        kept=len(kept),
        model=result.model,
        prompt_version=PROMPT_VERSION,
    )


__all__ = [
    "KEY",
    "PROMPT_VERSION",
    "VERSION",
    "DeckEmptyBatchError",
    "build_deck",
    "deck_title",
    "items_of",
    "keep_valid",
    "strip_ordering",
    "validate",
]
