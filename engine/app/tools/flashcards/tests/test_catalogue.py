"""Browsing the seeded pool (#1009).

The point of the catalogue is that it reads the pool and nothing else: no generation, no cards
handed over, and nothing that can cost money. These pin the parts that are easy to get wrong —
which topics are offered, how many, and in what order.
"""

from __future__ import annotations

import ast
import inspect

from app.tools.flashcards import catalogue


def test_a_browse_can_never_generate_anything() -> None:
    """The whole safety property, in one assertion.

    A browse is a page view: it happens whenever anybody opens the tool. If it could reach the
    model, opening the library would spend money per visit.
    """
    tree = ast.parse(inspect.getsource(catalogue))

    # Read the imports rather than the prose: the module explains the generate path in its
    # docstring, and a substring search would trip over its own documentation.
    imported = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module:
            imported.add(node.module)
        elif isinstance(node, ast.Import):
            imported.update(alias.name for alias in node.names)

    for forbidden in ("app.core.llm", "google.genai", "google", "app.tools.flashcards.service"):
        assert forbidden not in imported, f"the catalogue must not import {forbidden}"

    called = {
        node.func.id if isinstance(node.func, ast.Name) else getattr(node.func, "attr", "")
        for node in ast.walk(tree)
        if isinstance(node, ast.Call)
    }
    assert "build_deck" not in called
    assert "generate_structured" not in called


def test_end_of_unit_tests_are_not_offered_as_something_to_learn() -> None:
    """#1002 seeded every hub topic, and a few hundred of them are unit tests.

    They are real topics and the cards are real, but a shelf of twenty decks all called "Unit
    test" is not a library. They stay in the pool and out of the browse.
    """
    assert "unit test" in catalogue.TEST_TOPIC_WORDS
    assert "end of unit test" in catalogue.TEST_TOPIC_WORDS

    source = inspect.getsource(catalogue.browse)
    # Excluded rather than merely sorted last.
    assert "~RhTopic.name.ilike" in source


def test_a_browse_is_shuffled_rather_than_alphabetical() -> None:
    """1,622 topics in name order is the same twenty every time somebody opens the page."""
    source = inspect.getsource(catalogue.browse)

    assert "func.random()" in source
    assert "order_by(shuffle)" in source


def test_a_seed_makes_the_shuffle_repeatable() -> None:
    """Without this a test could only assert that something came back, and a second page of the
    same browse would show the first page's decks again."""
    assert "seed" in inspect.signature(catalogue.browse).parameters


def test_a_browse_cannot_be_asked_for_the_whole_library_at_once() -> None:
    """A page is a page. 1,622 rows in one response is nobody's idea of one."""
    assert catalogue.MAX_LIMIT <= 60

    source = inspect.getsource(catalogue.browse)
    assert "min(limit, MAX_LIMIT)" in source
    # And a nonsense limit cannot turn into no limit at all.
    assert "max(1," in source


def test_a_half_filled_pool_is_not_offered_as_a_deck() -> None:
    """A topic with three cards in it is a seed that went wrong, not a deck worth opening."""
    source = inspect.getsource(catalogue.browse)

    assert "having(" in source
    assert ">= 6" in source


def test_the_names_come_from_the_mirror_not_the_pool() -> None:
    """The pool is keyed on ids; a topic renamed upstream should browse under its new name."""
    source = inspect.getsource(catalogue._base)

    assert "RhTopic.name" in source
    assert "RhUnit.name" in source
    assert "RhSubject.name" in source
    # The pool's own stored title is deliberately not what is shown.
    assert "deck_title" not in source


def test_a_pool_is_labelled_with_the_year_it_was_written_for() -> None:
    """A unit offered to two years has two pools, and a Year 3 deck is not a Year 6 deck.

    Without matching the mirror's year name against the pool's own, a second availability row
    would label one pool with the other year's name.
    """
    source = inspect.getsource(catalogue._base)

    assert "RhYearGroup.name == FlashcardRow.year_group" in source


def test_the_shelf_is_not_filtered_by_prompt_version() -> None:
    """A prompt bump must not empty the library (#1052).

    The query used to require `prompt_version == PROMPT_VERSION`. Bumping the prompt to `@3`
    therefore hid every deck written under `@2` — the whole shelf read "nothing written yet" over
    a pool holding 1,355 perfectly good cards, and stayed that way until a full re-seed (thousands
    of model calls) had finished.

    Browsing an older deck is safe: card shapes only gain fields and the screen reads well
    without them, and opening one goes through `build_deck`, which *does* key on the exact
    version and regenerates it on the way to the learner.
    """
    compiled = str(catalogue._base())
    assert "prompt_version" not in compiled
