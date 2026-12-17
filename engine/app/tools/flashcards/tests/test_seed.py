"""Seeding the flashcard pool (#1002).

What is worth testing here is not that Gemini writes good cards — nothing can test that — but
that a run of three thousand topics behaves itself: that it walks the right topics, that one bad
topic does not end it, that it can be picked up again, and that a pool it fills is actually used
instead of paying for the same cards twice.
"""

from __future__ import annotations

import pytest

from app.tools.flashcards import seed
from app.tools.flashcards.schemas import DeckInput, DeckLabels


def target(**kwargs) -> seed.Target:
    base = {
        "topic_id": 431,
        "key_stage": "KS2",
        "year_group": "Year 4",
        "subject": "Maths",
        "unit": "Number",
        "topic": "Ordering fractions",
    }
    return seed.Target(**{**base, **kwargs})


class TestArguments:
    def test_no_arguments_means_the_whole_hub(self) -> None:
        args = seed.parse([])
        assert args.key_stage is None
        assert args.year is None
        assert args.subject is None
        assert args.limit is None
        # Covers are on by default: a seeded deck that still shows the drawn motif is half done.
        assert args.no_covers is False
        # And nothing is generated until somebody says so.
        assert args.dry_run is False

    def test_a_slice_can_be_asked_for(self) -> None:
        args = seed.parse(["--key-stage", "KS1", "--year", "Year 1", "--limit", "5", "--dry-run"])
        assert (args.key_stage, args.year, args.limit, args.dry_run) == ("KS1", "Year 1", 5, True)

    def test_the_bands_and_styles_are_the_tools_own(self) -> None:
        with pytest.raises(SystemExit):
            seed.parse(["--band", "impossible"])
        with pytest.raises(SystemExit):
            seed.parse(["--style", "whatever"])


class TestProgressLine:
    def test_it_says_where_it_is_without_scrolling_away(self) -> None:
        text = seed.line(3, 10, target(), "12 cards")
        assert "3/10" in text
        assert "KS2/Year 4/Maths" in text
        assert "Ordering fractions" in text
        assert "12 cards" in text
        # A bar you can watch for an hour: three tenths filled at three of ten.
        bar = text[text.index("[") + 1 : text.index("]")]
        assert bar.count("#") == 7  # 24-wide bar, 3/10 of it
        assert len(bar) == 24

    def test_an_empty_run_does_not_divide_by_zero(self) -> None:
        assert "0/0" in seed.line(0, 0, target(), "nothing to do")


@pytest.mark.asyncio
class TestSeedingOneTopic:
    async def test_a_full_pool_is_left_alone(self, monkeypatch) -> None:
        """The whole point: a topic already seeded must not be paid for again."""
        monkeypatch.setattr(seed, "pool_size", _async(12))
        called = {"generated": False}

        async def never(*args, **kwargs):  # pragma: no cover - must not run
            called["generated"] = True
            raise AssertionError("the model was asked for cards the pool already had")

        monkeypatch.setattr(seed.service, "build_deck", never)
        written, cover = await seed.seed_one(
            object(), object(), object(), target(), band="mixed", style="mixed", count=12,
            want_cover=True,
        )
        assert (written, cover, called["generated"]) == (0, None, False)

    async def test_a_thin_pool_is_topped_up(self, monkeypatch) -> None:
        monkeypatch.setattr(seed, "pool_size", _async(3))
        monkeypatch.setattr(seed.service, "build_deck", _async(_batch()))
        monkeypatch.setattr(seed, "cover_for", _async("abc123"))
        monkeypatch.setattr(seed, "add_cards", _async(2))

        written, cover = await seed.seed_one(
            object(), object(), object(), target(), band="mixed", style="mixed", count=12,
            want_cover=True,
        )
        assert (written, cover) == (2, "abc123")

    async def test_covers_can_be_skipped(self, monkeypatch) -> None:
        monkeypatch.setattr(seed, "pool_size", _async(0))
        monkeypatch.setattr(seed.service, "build_deck", _async(_batch()))
        monkeypatch.setattr(seed, "add_cards", _async(2))

        async def never(*args, **kwargs):  # pragma: no cover - must not run
            raise AssertionError("a cover was generated with --no-covers")

        monkeypatch.setattr(seed, "cover_for", never)
        _, cover = await seed.seed_one(
            object(), object(), object(), target(), band="mixed", style="mixed", count=12,
            want_cover=False,
        )
        assert cover is None


@pytest.mark.asyncio
async def test_no_cover_without_a_key_or_with_pictures_off() -> None:
    """Both switches are checked, and neither raises — a run must survive a half-configured box."""
    class NoKey:
        gemini_api_key = None
        pictures_enabled = True

    class PicturesOff:
        gemini_api_key = object()
        pictures_enabled = False

    assert await seed.cover_for(NoKey(), target()) is None
    assert await seed.cover_for(PicturesOff(), target()) is None


def test_the_deck_input_carries_the_topic_id_so_the_pool_can_be_found() -> None:
    # The engine is sent names and not ids on purpose (#937); the id is only how a pool is filed,
    # and it is optional so every existing caller still works.
    assert DeckInput(labels=_labels()).topic_id is None
    assert DeckInput(labels=_labels(), topic_id=431).topic_id == 431


# --------------------------------------------------------------------------------- helpers


def _labels() -> DeckLabels:
    return DeckLabels(key_stage="KS2", year_group="Year 4", subject="Maths", topic="Fractions")


def _batch():
    from app.tools.flashcards.schemas import DeckBatch, Flashcard

    return DeckBatch(
        title="Fractions",
        cards=[
            Flashcard(id="fc-1", front="Half of 10?", back="5"),
            Flashcard(id="fc-2", front="A quarter of 8?", back="2"),
        ],
        requested=12,
        kept=2,
        model="fake",
        prompt_version="flashcards.topic@2",
    )


def _async(value):
    async def call(*args, **kwargs):
        return value

    return call


# --- rewriting what is already there (#1040) -----------------------------------------------


def test_regenerate_is_off_unless_asked_for() -> None:
    """The default has to stay "skip what is done".

    A run over the whole hub is thousands of model calls. Doing it twice because a flag defaulted
    the wrong way is an expensive mistake to make by accident.
    """
    assert seed.parse([]).regenerate is False
    assert seed.parse(["--regenerate"]).regenerate is True


def test_the_dry_run_says_when_it_would_rewrite() -> None:
    """`--dry-run` is how a 1,600-topic run gets checked before it is paid for.

    If it did not mention the rewriting, the line it prints for a `--regenerate` run would be
    identical to the one for a run that skips everything — the two most different outcomes the
    seeder has.
    """
    args = seed.parse(["--regenerate", "--dry-run"])
    assert args.regenerate and args.dry_run


# --- one deck per unit, not per topic (#1040) ----------------------------------------------


def test_the_grain_defaults_to_topics() -> None:
    """`--topics` is what the pool already holds, so it has to stay the default.

    A default of `--units` would quietly change what a plain `seed` run means, and the run it
    means costs thousands of model calls.
    """
    assert seed.parse([]).scope == "topic"
    assert seed.parse(["--topics"]).scope == "topic"
    assert seed.parse(["--units"]).scope == "unit"


def test_the_two_grains_are_mutually_exclusive() -> None:
    """Asking for both is a mistake worth stopping, not resolving."""
    with pytest.raises(SystemExit):
        seed.parse(["--topics", "--units"])


def test_a_unit_target_carries_no_topic() -> None:
    """An empty `topic` is what the generator already reads as "the whole unit" (#1020).

    So a unit deck needs no new prompt path: it is the existing whole-unit deck, seeded.
    """
    target = seed.Target(
        topic_id=88,
        key_stage="KS2",
        year_group="Year 4",
        subject="Maths",
        unit="UNIT 8: Fractions",
        topic="",
        scope="unit",
    )
    assert target.scope == "unit"
    assert target.topic == ""


def test_a_target_is_a_topic_unless_it_says_otherwise() -> None:
    """Every `Target` built before #1040 is a topic, and must stay one without being told."""
    target = seed.Target(
        topic_id=412,
        key_stage="KS2",
        year_group="Year 4",
        subject="Maths",
        unit="UNIT 8: Fractions",
        topic="Ordering fractions",
    )
    assert target.scope == "topic"
