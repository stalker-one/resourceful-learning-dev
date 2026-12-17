"""Answer tiles (#1022).

Two things are worth protecting. Tiles are asked for **only** where they belong — a GCSE learner
revising does not want three buttons with emoji on them — and a malformed set costs the card its
tiles rather than costing the learner the card.
"""

from __future__ import annotations

from app.tools.flashcards.prompts import deck_prompt, early_years
from app.tools.flashcards.schemas import CardOption, Flashcard
from app.tools.flashcards.service import validate


def a_prompt(key_stage: str) -> str:
    return deck_prompt(
        count=12,
        topic="Rhyming words",
        unit="Unit 2: Phonics",
        subject="English",
        key_stage=key_stage,
        year_group="Year 1",
        band="mixed",
        style="mixed",
        avoid=[],
    )


def a_card(options: list[CardOption]) -> Flashcard:
    return Flashcard(id="c1", front="Which word rhymes with cat?", back="bat", options=options)


def test_only_the_youngest_are_asked_for_tiles() -> None:
    assert early_years("KS1")
    assert early_years("Reception")
    assert early_years("EYFS")
    assert not early_years("KS2")
    assert not early_years("KS3")
    assert not early_years("GCSE")


def test_the_tile_rules_reach_a_ks1_deck_and_no_other() -> None:
    assert "options" in a_prompt("KS1")
    assert "one emoji" in a_prompt("KS1")
    # A teenager revising gets the deck they always got.
    assert "one emoji" not in a_prompt("GCSE")
    assert "one emoji" not in a_prompt("KS3")


def test_a_good_set_of_tiles_is_kept() -> None:
    card = a_card(
        [
            CardOption(label="cap", icon="🧢"),
            CardOption(label="bat", icon="🦇", correct=True),
            CardOption(label="dog", icon="🐶"),
        ]
    )

    validate([card], key_stage="KS1", avoid=[])

    assert len(card.options) == 3
    assert sum(option.correct for option in card.options) == 1


def test_two_right_answers_costs_the_tiles_not_the_card() -> None:
    """The repair is to drop the tiles. What is left is an ordinary card, which is still good."""
    card = a_card(
        [
            CardOption(label="bat", correct=True),
            CardOption(label="hat", correct=True),
        ]
    )

    findings = validate([card], key_stage="KS1", avoid=[])

    assert card.options == []
    # And nothing blocking, so the card survives into the deck.
    assert not [finding for finding in findings if finding.is_blocking and finding.item_ref == "c1"]


def test_no_right_answer_costs_the_tiles() -> None:
    card = a_card([CardOption(label="cap"), CardOption(label="bat")])

    validate([card], key_stage="KS1", avoid=[])

    assert card.options == []


def test_one_tile_is_not_a_question() -> None:
    card = a_card([CardOption(label="bat", correct=True)])

    validate([card], key_stage="KS1", avoid=[])

    assert card.options == []


def test_a_blank_label_costs_the_tiles() -> None:
    card = a_card(
        [
            CardOption(label="bat", correct=True),
            CardOption(label="   "),
        ]
    )

    validate([card], key_stage="KS1", avoid=[])

    assert card.options == []


def test_a_card_without_tiles_is_left_entirely_alone() -> None:
    """The normal case, and by far the most common one."""
    card = a_card([])

    validate([card], key_stage="KS2", avoid=[])

    assert card.options == []
    assert card.front and card.back


def test_three_tiles_wearing_the_same_picture_are_dropped() -> None:
    """A row of identical glyphs is the answer three times, not a question (#1118).

    The card rests on a child telling the pictures apart — cap, cat, bat. A KS1 money deck
    shipped "Which coin is this?" over three coin emoji with 1p, 2p and 5p written underneath:
    one picture, three times, and the label doing all the work. For a child who cannot read the
    label, there is nothing on the card to choose between.

    The tiles go and the card stays, as with every other tile fault: what is left is an ordinary
    card to turn over, which is still a good card.
    """
    card = a_card(
        [
            CardOption(label="1p", icon="\U0001fa99"),
            CardOption(label="2p", icon="\U0001fa99"),
            CardOption(label="5p", icon="\U0001fa99", correct=True),
        ]
    )

    validate([card], key_stage="KS1", avoid=[])

    assert card.options == []
    assert card.front and card.back


def test_tiles_that_merely_share_one_picture_are_kept() -> None:
    """Only *every* tile wearing the same glyph is the fault.

    Two of three matching is a weaker card, but the third still gives a child something to
    choose, and dropping the tiles there would take away more than it fixed.
    """
    card = a_card(
        [
            CardOption(label="cat", icon="\U0001f431"),
            CardOption(label="cap", icon="\U0001f431"),
            CardOption(label="bat", icon="\U0001f987", correct=True),
        ]
    )

    validate([card], key_stage="KS1", avoid=[])

    assert len(card.options) == 3
