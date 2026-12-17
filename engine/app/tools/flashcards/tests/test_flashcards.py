"""``flashcards``: what a card must pass before a learner revises from it.

Nobody marks a flashcard. A wrong quiz answer is caught the moment a learner argues with it; a
wrong card is simply learned. So the checks here are about the two ways a generated card is
quietly useless — it answers itself, or it asks the learner to look at something that is not
there — and about the deck not repeating itself.
"""

from __future__ import annotations

from typing import Any

import pytest

from app.core.llm import FakeProvider, LlmService
from app.tools.flashcards import prompts, service
from app.tools.flashcards.schemas import MAX_BULLET, MAX_BULLETS, DeckInput, DeckLabels, Flashcard

KS2 = {"key_stage": "KS2", "avoid": []}

LABELS = {
    "keyStage": "KS2",
    "yearGroup": "Year 5",
    "subject": "Science",
    "unit": "Plants",
    "topic": "Photosynthesis",
}


def card(**overrides: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "id": "c1",
        "front": "Photosynthesis",
        "back": "How plants make their own food using light.",
        "hint": "",
        "difficulty": "foundation",
    }
    base.update(overrides)
    return base


def codes(*cards: dict[str, Any], **kwargs: Any) -> set[tuple[str, str]]:
    parsed = [Flashcard.model_validate(c) for c in cards]
    settings = {**KS2, **kwargs}
    return {(f.item_ref or "", f.code) for f in service.validate(parsed, **settings)}


# --- a card that answers itself teaches nothing ---------------------------------------------


def test_a_good_card_passes() -> None:
    assert codes(card()) == set()


def test_a_front_that_quotes_its_own_back_is_blocked() -> None:
    giveaway = card(
        id="quoted",
        front="What is photosynthesis — how plants make their own food using light?",
    )
    assert ("quoted", "ANSWER_IN_FRONT") in codes(giveaway)


def test_a_front_made_of_the_back_is_blocked_even_when_reworded() -> None:
    # Not a quote, but every word that matters is already on the front.
    reworded = card(
        id="reworded",
        front="Which process describes plants making their own food using light?",
        back="Plants making their own food using light.",
    )
    assert ("reworded", "ANSWER_IN_FRONT") in codes(reworded)


def test_a_short_back_is_allowed_to_share_the_front_s_words() -> None:
    # "8" or "mitochondria" cannot give itself away, and a front naming the thing is the point.
    for back in ["8", "Mitochondria"]:
        assert codes(card(id="short", front="How many legs has a spider?", back=back)) == set()


def test_a_card_needs_both_sides() -> None:
    # Checked in the service, not on the model: a response schema carrying length limits is one
    # Gemini refuses outright, so the model stays permissive and the deck loses one card.
    assert ("blank", "MISSING_FRONT") in codes(card(id="blank", front="   "))
    assert ("empty", "MISSING_BACK") in codes(card(id="empty", back=""))


def test_a_card_too_long_to_use_is_dropped() -> None:
    assert ("essay", "BACK_TOO_LONG") in codes(card(id="essay", back="word " * 120))


# --- a deck should not repeat itself ----------------------------------------------------------


def test_a_card_already_in_the_deck_is_dropped() -> None:
    found = codes(card(id="again"), avoid=["Photosynthesis"])
    assert ("again", "DUPLICATE_FRONT") in found


def test_the_same_front_twice_in_one_batch_is_dropped_once() -> None:
    found = codes(card(id="first"), card(id="second"))
    assert ("second", "DUPLICATE_FRONT") in found
    assert ("first", "DUPLICATE_FRONT") not in found


# --- a card that promises a picture must ship one ---------------------------------------------


def test_a_counting_front_with_nothing_drawn_is_blocked() -> None:
    bare = card(id="bare", front="How many stars can you see?", back="8")
    assert ("bare", "MISSING_VISUAL") in codes(bare)


def test_the_same_card_passes_once_the_picture_is_there() -> None:
    drawn = card(
        id="drawn",
        front="How many stars can you see?",
        back="8",
        visual={"renderType": "counting_objects", "object": "star", "count": 8, "columns": 4},
    )
    assert codes(drawn) == set()


def test_a_picture_that_disagrees_with_the_back_is_blocked() -> None:
    wrong = card(
        id="wrong",
        front="How many stars can you see?",
        back="9",
        visual={"renderType": "counting_objects", "object": "star", "count": 8, "columns": 4},
    )
    assert ("wrong", "VISUAL_ANSWER_MISMATCH") in codes(wrong)


def test_the_smaller_group_is_derived_rather_than_believed() -> None:
    wrong = card(
        id="groups",
        front="Which group has fewer counters?",
        back="Group A",
        visual={
            "renderType": "compare_groups",
            "object": "counter",
            "groupLabels": ["Group A", "Group B"],
            "groupCounts": [7, 3],
        },
    )
    assert ("groups", "VISUAL_ANSWER_MISMATCH") in codes(wrong)


# --- the prompt ---------------------------------------------------------------------------


def test_the_prompt_carries_the_whole_curriculum_position() -> None:
    text = prompts.deck_prompt(
        count=12,
        topic="Photosynthesis",
        unit="Plants",
        subject="Science",
        key_stage="KS2",
        year_group="Year 5",
        band="mixed",
        style="definitions",
        avoid=["Chlorophyll"],
    )
    for fragment in ["Photosynthesis", "Plants", "Science", "KS2", "Year 5", "12"]:
        assert fragment in text
    # The style changes what is asked for, not just the label.
    assert "Key terms on the front" in text
    # And a top-up is told what is already there.
    assert "Chlorophyll" in text


def test_the_prompt_always_states_the_picture_rule() -> None:
    text = prompts.deck_prompt(
        count=6,
        topic="Counting to 10",
        unit="Number",
        subject="Maths",
        key_stage="KS1",
        year_group="Year 1",
        band="foundation",
        style="mixed",
        avoid=[],
    )
    assert "never ship a card that refers to a picture that does not exist" in text
    assert "counting_objects" in text


def test_the_stage_note_falls_back_rather_than_failing() -> None:
    assert prompts.stage_note("GCSE") == prompts.STAGE_NOTES["KS4"]
    assert prompts.stage_note("A Level") == prompts.STAGE_NOTES["KS5"]
    assert prompts.stage_note("who knows") == prompts.STAGE_NOTES["KS3"]


# --- the batch ----------------------------------------------------------------------------


def test_the_deck_is_named_after_the_topic() -> None:
    assert service.deck_title("Photosynthesis", "mixed") == "Photosynthesis"
    assert service.deck_title("Photosynthesis", "definitions") == "Photosynthesis — key terms"
    assert service.deck_title("Trigonometry", "formulae") == "Trigonometry — formulae"


@pytest.mark.anyio
async def test_a_batch_of_nothing_usable_is_an_error_not_an_empty_deck() -> None:
    # Every card promised a picture and none drew one, so nothing is left to revise from.
    llm = LlmService(
        FakeProvider().queue_json({"cards": [card(front="How many stars can you see?", back="8")]})
    )
    request = DeckInput.model_validate({"labels": LABELS})
    with pytest.raises(service.DeckEmptyBatchError):
        await service.build_deck(llm, request)


@pytest.mark.anyio
async def test_ids_are_rewritten_so_decks_can_be_pooled_together() -> None:
    llm = LlmService(
        FakeProvider().queue_json(
            {
                "cards": [
                    card(id="c1", front="Photosynthesis"),
                    card(
                        id="c2", front="Chlorophyll", back="The green pigment that absorbs light."
                    ),
                ]
            }
        )
    )
    request = DeckInput.model_validate({"labels": LABELS})
    batch = await service.build_deck(llm, request)

    assert batch.kept == 2
    assert batch.title == "Photosynthesis"
    # The model always numbers from c1; a pool holding two batches would collide.
    assert all(c.id.startswith("fc-") for c in batch.cards)
    assert len({c.id for c in batch.cards}) == 2


# --- shapes (#954) -----------------------------------------------------------------------


def shape_card(**overrides: Any) -> dict[str, Any]:
    """The card the brief asks for: a diagram question that now has a diagram."""
    base: dict[str, Any] = {
        "id": "s1",
        "front": "Which shape has a flat base and a pointed top?",
        "back": "The cone",
        "hint": "",
        "difficulty": "foundation",
        "visual": {
            "renderType": "shapes",
            "shapes": ["cone", "cube", "sphere", "cylinder"],
        },
    }
    base.update(overrides)
    return base


def test_a_shape_card_passes_with_its_shapes_drawn() -> None:
    assert codes(shape_card()) == set()


def test_a_shape_picture_with_nothing_in_it_is_blocked() -> None:
    empty = shape_card(id="empty", visual={"renderType": "shapes", "shapes": []})
    assert ("empty", "VISUAL_EMPTY") in codes(empty)


def test_too_many_shapes_to_compare_is_blocked() -> None:
    crowded = shape_card(
        id="crowded",
        visual={
            "renderType": "shapes",
            "shapes": ["cone", "cube", "sphere", "cylinder", "pyramid"],
        },
    )
    assert ("crowded", "VISUAL_TOO_MANY") in codes(crowded)


def test_labelling_half_the_row_is_blocked() -> None:
    # Named shapes are a legend; naming two of four reads as a mistake rather than a choice.
    half = shape_card(
        id="half",
        visual={
            "renderType": "shapes",
            "shapes": ["cone", "cube", "sphere"],
            "shapeLabels": ["Cone"],
        },
    )
    assert ("half", "VISUAL_LABELS_MISMATCH") in codes(half)


def test_the_prompt_asks_for_a_picture_on_shape_cards() -> None:
    text = prompts.deck_prompt(
        count=8,
        topic="2-D and 3-D shapes",
        unit="Geometry",
        subject="Maths",
        key_stage="KS2",
        year_group="Year 3",
        band="mixed",
        style="mixed",
        avoid=[],
    )
    assert "flat base" in text
    assert "renderType: shapes" in text


def test_a_card_that_points_at_nothing_is_blocked() -> None:
    """The quiet way a card goes unanswerable (#954).

    A live deck on "Identifying 3D shapes" came back with "Name this 3D shape." and "How many
    flat faces does this 3D shape have?" on cards with no shape drawn. Nothing in those sentences
    says look or see, so the first version of the check let them straight through.
    """
    for front in ["Name this 3D shape.", "How many flat faces does this 3D shape have?"]:
        card_ = shape_card(id="deictic", front=front, back="A cube", visual=None)
        assert ("deictic", "MISSING_VISUAL") in codes(card_), front


def test_a_card_that_describes_itself_is_left_alone() -> None:
    # "This shape has ..." is the description, not a pointer: the learner answers from the words.
    described = shape_card(
        id="described",
        front="This shape has two circular flat faces and one curved surface.",
        back="A cylinder",
        visual=None,
    )
    assert codes(described) == set()

    # And naming a shape the sentence describes needs no picture either.
    named = shape_card(
        id="named",
        front="Name the 3D shape with six rectangular faces.",
        back="A cuboid",
        visual=None,
    )
    assert codes(named) == set()


def test_the_same_pointing_card_passes_once_the_shape_is_drawn() -> None:
    drawn = shape_card(
        id="drawn",
        front="Name this 3D shape.",
        back="A cone",
        visual={"renderType": "shapes", "shapes": ["cone"]},
    )
    assert codes(drawn) == set()


# --- the explanation under the answer (#1037) ---------------------------------------------


def test_detail_is_optional_and_absent_on_older_cards() -> None:
    """Every card in the seeded pool was written before `detail` existed.

    If this field were required, or its absence were a finding, the eighteen thousand cards
    already generated would start failing validation the moment they were re-read.
    """
    card = Flashcard(front="A sphere", back="Perfectly round")
    assert card.detail == []
    assert card.icon == ""
    assert service._shape(card) == []


def test_bullets_are_trimmed_rather_than_losing_the_card() -> None:
    """An over-long or over-long-winded explanation must not cost us the card.

    `front` and `back` are dropped when they run long, because a card that cannot be read or
    checked is not a card. The explanation is decoration on a card that already works, so it is
    cut to size instead.
    """
    card = Flashcard(
        front="A sphere",
        back="Round",
        detail=["- " + "a" * 400, "", "  second point  ", "third", "fourth"],
    )

    assert len(card.detail) == MAX_BULLETS
    assert all(len(line) <= MAX_BULLET for line in card.detail)
    # The leading bullet glyph and the blank line are the model's, not ours to keep.
    assert card.detail[0].startswith("a")
    assert card.detail[1] == "second point"
    assert service._shape(card) == []


def test_a_single_string_of_prose_is_accepted_and_split() -> None:
    """A schema the model only half-follows should not cost us the card either.

    `detail` is a list, and a model that answers with one paragraph is common enough to handle
    rather than discard: it is split on its sentences.
    """
    card = Flashcard(front="f", back="b", detail="One point. Two points. Three points.")
    assert card.detail == ["One point", "Two points", "Three points."]


def test_the_prompt_asks_for_bullets_a_short_back_and_a_picture() -> None:
    """The fields exist in the schema; this is what makes the model fill them in.

    Worth its own test because the two live in different files, and a schema field the prompt
    never mentions comes back empty on every card without anything failing.
    """
    from app.tools.flashcards import prompts

    assert "`detail` is a list of SHORT bullets" in prompts.SYSTEM
    assert "`icon` is one emoji" in prompts.SYSTEM
    # The back is the answer alone — the reasoning moved to the bullets.
    assert "The `back` is the answer and nothing else" in prompts.SYSTEM
    assert prompts.VERSION >= 3
# --- deck titles without the hub's ordering numbers (#1039) --------------------------------


def test_a_leading_ordering_number_is_dropped_from_the_title() -> None:
    """Hub topics carry their position in the unit: "3. Observing plant growth".

    Inside a unit that number orders the list. On a shelf of decks from across the curriculum it
    reads as a ranking, which is not what it is.
    """
    from app.tools.flashcards.service import deck_title, strip_ordering

    assert strip_ordering("3. Observing plant growth") == "Observing plant growth"
    assert strip_ordering("2) Fractions") == "Fractions"
    assert strip_ordering("03 - Forces") == "Forces"
    assert deck_title("4. Ordering fractions", "mixed") == "Ordering fractions"


def test_multi_level_numbering_goes_too() -> None:
    """GCSE numbers its topics "1.17", not "1." (#1104).

    The first pattern wanted a separator with whitespace after it. In "1.17 Exact Calculations"
    the dot sits between two digits, so nothing matched and the number stayed — 91 topics, all of
    them the GCSE maths ones a learner sees first on the KS4 shelf.

    These are the real names from the shelf, not invented ones.
    """
    from app.tools.flashcards.service import strip_ordering

    assert strip_ordering("1.17 Exact Calculations") == "Exact Calculations"
    assert strip_ordering("2.14 Expanding and Factorising Quadratics") == (
        "Expanding and Factorising Quadratics"
    )
    assert strip_ordering("6.1 Sampling and Population") == "Sampling and Population"
    assert strip_ordering("4.32 Vector Arithmetic and Geometry") == "Vector Arithmetic and Geometry"
    # Three levels, and a colon inside the name that must survive.
    assert strip_ordering("2.19 Mastering Functions: Notation") == "Mastering Functions: Notation"


def test_a_number_that_is_part_of_the_name_is_kept() -> None:
    """A digit only starts a prefix when whitespace follows it.

    "2D shapes" keeps its 2 because the D is not whitespace — that is the whole guard now.

    The pattern used to demand a separator as well, to protect names like "10 more and 10 less"
    where the leading number *is* the topic. That guard is gone deliberately: a leading number is
    now stripped whether or not a separator follows, because the numbering is noise on a shelf.
    Checked against the mirror before changing it — **no topic in the curriculum begins with a
    bare number and a space**, so nothing in the data is renamed by this. If one ever appears it
    will lose its number, and that is the known trade.
    """
    from app.tools.flashcards.service import strip_ordering

    assert strip_ordering("2D shapes") == "2D shapes"
    assert strip_ordering("3D modelling") == "3D modelling"
    assert strip_ordering("Fractions") == "Fractions"
    # Nothing but a number: keep it, because a deck with no title at all is worse.
    assert strip_ordering("5") == "5"
    assert strip_ordering("1.17") == "1.17"
# --- a unit's pool is not a topic's (#1040) ------------------------------------------------


def test_the_pool_key_tells_a_unit_deck_from_a_topic_deck() -> None:
    """The hub numbers units and topics in separate tables.

    Unit 42 and topic 42 are different things, so filing both under the number alone would have
    a whole-unit deck served from some unrelated topic's cards.
    """
    from app.tools.flashcards.service import pool_key

    labels = DeckLabels(key_stage="KS2", subject="Maths", unit="UNIT 8", topic="Fractions")
    assert pool_key(DeckInput(labels=labels, topic_id=42)) == ("topic", 42)
    assert pool_key(DeckInput(labels=labels, unit_id=42)) == ("unit", 42)


def test_a_request_naming_a_topic_reads_the_topic_pool() -> None:
    """Both ids given: the topic wins.

    A request that names a topic is asking for that topic, however much else it also names —
    and it names a unit on every single request, because the labels carry one.
    """
    from app.tools.flashcards.service import pool_key

    labels = DeckLabels(key_stage="KS2", subject="Maths", unit="UNIT 8", topic="Fractions")
    assert pool_key(DeckInput(labels=labels, topic_id=7, unit_id=88)) == ("topic", 7)


def test_the_icon_rule_only_allows_a_thing_with_a_picture() -> None:
    """The model was picturing the *idea* rather than the subject matter (#1059).

    At `@3` "Mixing of genetic material from two parents" came back with a dice and "No genetic
    variation" with a falling chart. The rule said "leave it empty rather than reaching for
    something vague" and the model reached anyway, because a dice is not vague — it is a precise
    picture of the wrong thing.

    So the rule now names what qualifies (a physical thing with an obvious picture), says empty
    is the normal result above KS2, and gives those two failures as examples of what not to do.
    """
    from app.tools.flashcards import prompts

    assert "ONLY when the answer names a physical thing" in prompts.SYSTEM
    assert "Leave it EMPTY for anything abstract" in prompts.SYSTEM
    # The two real failures, named so the model has something to match against.
    assert "dice" in prompts.SYSTEM
    assert "falling chart" in prompts.SYSTEM
    # Content changed, so decks written under the old rule are distinguishable.
    assert prompts.VERSION >= 4
