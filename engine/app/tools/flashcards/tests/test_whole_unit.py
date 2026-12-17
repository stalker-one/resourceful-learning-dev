"""A deck written across a whole unit (#1020).

A learner who asks for "fractions" rather than "ordering fractions" is asking a different
question, and the prompt has to say so — otherwise the model is told to write twelve cards on one
topic and handed a unit name as the topic, which produces twelve cards on whichever corner of the
unit it decided to read as the topic.
"""

from __future__ import annotations

from app.tools.flashcards.prompts import deck_prompt
from app.tools.flashcards.service import deck_title


def a_prompt(*, topic: str, unit: str = "Unit 8: Fractions", avoid: list[str] | None = None) -> str:
    return deck_prompt(
        count=12,
        topic=topic,
        unit=unit,
        subject="Maths",
        key_stage="KS2",
        year_group="Year 4",
        band="mixed",
        style="mixed",
        avoid=avoid or [],
    )


def test_a_topic_deck_is_told_to_stay_on_the_topic() -> None:
    prompt = a_prompt(topic="4. Ordering fractions")

    assert "on one topic" in prompt
    assert "Topic: 4. Ordering fractions" in prompt
    assert "Stay on this topic" in prompt


def test_a_unit_deck_is_told_to_spread_across_the_unit() -> None:
    prompt = a_prompt(topic="")

    assert "on one unit" in prompt
    assert "Spread the deck across the whole unit" in prompt
    # And it is never handed an empty topic line to write against.
    assert "Topic:" not in prompt
    assert "Unit: Unit 8: Fractions" in prompt


def test_a_unit_deck_is_not_told_to_stay_on_a_topic_it_does_not_have() -> None:
    """The two instructions contradict each other; only one may be in the prompt."""
    prompt = a_prompt(topic="")

    assert "Stay on this topic" not in prompt


def test_whitespace_is_not_a_topic() -> None:
    """A browser sending `topic: " "` must not produce a deck about a space."""
    assert "on one unit" in a_prompt(topic="   ")


def test_the_avoid_list_calls_it_what_it_is() -> None:
    topic_deck = a_prompt(topic="4. Ordering fractions", avoid=["What is a fraction?"])
    unit_deck = a_prompt(topic="", avoid=["What is a fraction?"])

    assert "This topic already has cards" in topic_deck
    assert "This unit already has cards" in unit_deck


def test_a_unit_deck_is_named_after_its_unit() -> None:
    """Without this it is called "Revision", which is what every other deck would also be called."""
    assert deck_title("", "mixed", "Unit 8: Fractions") == "Unit 8: Fractions"
    # The topic wins over the unit — and arrives without the hub's ordering prefix (#1039).
    assert (
        deck_title("4. Ordering fractions", "mixed", "Unit 8: Fractions") == "Ordering fractions"
    )
    # The style suffixes still apply to whichever name was used.
    assert deck_title("", "formulae", "Unit 8: Fractions").startswith("Unit 8: Fractions")
    # Only with nothing at all does it fall back.
    assert deck_title("", "mixed", "") == "Revision"
