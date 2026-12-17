"""The shape of a deck request (#1020, #1027).

These exist because of a bug they would have caught and the tests I wrote did not. The whole-unit
work added a prompt that writes across a unit, and tests that called `deck_prompt()` **directly**
with `topic=""` — so they passed, while every real request died at the door with a 422, because
`DeckLabels.topic` was still `min_length=1`.

The lesson is the file: a request has to be tested through the schema that gates it, not past it.
"""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.tools.flashcards.schemas import DeckInput, DeckLabels


def labels(**overrides: object) -> dict[str, object]:
    base = {
        "keyStage": "KS1",
        "yearGroup": "Year 1",
        "subject": "Maths",
        "unit": "Unit 3: Shape (Geometry)",
        "topic": "1. Naming 2-D shapes",
    }
    base.update(overrides)
    return base


def test_a_topic_deck_is_accepted() -> None:
    request = DeckInput.model_validate({"labels": labels(), "count": 12})

    assert request.labels.topic == "1. Naming 2-D shapes"


def test_a_whole_unit_deck_is_accepted() -> None:
    """The 422. A unit with no topic is a real request and must get through."""
    request = DeckInput.model_validate({"labels": labels(topic=""), "count": 12})

    assert request.labels.topic == ""
    assert request.labels.unit == "Unit 3: Shape (Geometry)"


def test_a_missing_topic_key_is_a_whole_unit_deck() -> None:
    """The server omits the field rather than sending an empty one; both must mean the same."""
    payload = labels()
    del payload["topic"]

    request = DeckInput.model_validate({"labels": payload})

    assert request.labels.topic == ""


def test_whitespace_is_not_a_topic() -> None:
    request = DeckInput.model_validate({"labels": labels(topic="   ")})

    assert request.labels.topic == ""


def test_neither_a_topic_nor_a_unit_is_refused() -> None:
    """Otherwise the model is asked to write twelve cards on nothing, and will oblige."""
    with pytest.raises(ValidationError, match="topic or a unit"):
        DeckInput.model_validate({"labels": labels(topic="", unit="")})


def test_a_unit_alone_still_needs_a_subject_and_a_key_stage() -> None:
    """Relaxing the topic must not have relaxed anything else."""
    with pytest.raises(ValidationError):
        DeckLabels.model_validate(labels(topic="", subject=""))
    with pytest.raises(ValidationError):
        DeckLabels.model_validate(labels(topic="", keyStage=""))


def test_the_topic_id_is_still_optional() -> None:
    """A caller without one gets a generated deck and never reaches the seeded pool."""
    assert DeckInput.model_validate({"labels": labels()}).topic_id is None
    assert DeckInput.model_validate({"labels": labels(), "topicId": 431}).topic_id == 431
