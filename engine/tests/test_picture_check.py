"""Looking at the picture before printing it (#402).

Scoring compares words: what the question asked for against whatever title a library gave its
picture. The whole point of this check is the cases a title cannot settle, so the behaviour
worth pinning down is what happens when the model says no — and what happens when it cannot be
asked at all.
"""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest

from app.core.render.imagery.base import Candidate, Licence
from app.core.render.imagery.resolver import PictureResolver
from app.core.render.imagery.verify import GeminiPictureCheck, read_answer

PIXELS = b"\x89PNG\r\n\x1a\n not really a png, but bytes all the same"


@pytest.mark.parametrize(
    ("reply", "expected"),
    [
        ("yes", True),
        ("Yes.", True),
        ("YES — it is a two pence coin", True),
        ("no", False),
        ("No, this is a toothbrush.", False),
        ("**no**", False),
    ],
)
def test_the_models_one_word_is_read_as_a_decision(reply: str, expected: bool) -> None:
    assert read_answer(reply) is expected


def test_a_reply_that_leads_with_no_is_not_read_as_yes_for_mentioning_it() -> None:
    """Read from the front, not searched: a model that explains itself leads with the verdict."""
    assert read_answer("No - this is a photograph of a yes-and-no chart") is False


@pytest.mark.parametrize("reply", ["maybe", "", "   ", None, "I cannot tell from this image"])
def test_an_answer_that_is_neither_is_not_invented(reply: str | None) -> None:
    assert read_answer(reply) is None


def test_a_picture_is_kept_when_the_checker_has_no_client() -> None:
    """A verifier that cannot be reached costs us the verification, never the picture."""
    check = GeminiPictureCheck("gemini-2.5-flash", client=None)
    assert asyncio.run(check.shows(PIXELS, "image/png", "a British two pence coin")) is True


def test_a_picture_is_kept_when_the_model_raises() -> None:
    """A quota running out must not strip every illustration off the sheet."""

    class Exploding:
        class models:
            @staticmethod
            def generate_content(**_: object) -> object:
                raise RuntimeError("quota exceeded")

    check = GeminiPictureCheck("gemini-2.5-flash", client=Exploding())
    assert asyncio.run(check.shows(PIXELS, "image/png", "a human canine tooth")) is True


def test_a_picture_of_something_else_is_refused() -> None:
    check = GeminiPictureCheck("gemini-2.5-flash", client=_Answering("no, a toothbrush"))
    assert asyncio.run(check.shows(PIXELS, "image/png", "a human canine tooth")) is False


def test_a_picture_of_the_right_thing_is_kept() -> None:
    check = GeminiPictureCheck("gemini-2.5-flash", client=_Answering("yes"))
    assert asyncio.run(check.shows(PIXELS, "image/png", "a human canine tooth")) is True


def test_a_vector_picture_is_not_sent_to_a_model_that_reads_pixels() -> None:
    check = GeminiPictureCheck("gemini-2.5-flash", client=_Answering("no"))
    assert asyncio.run(check.shows(b"<svg/>", "image/svg+xml", "a horseshoe magnet")) is True


class _Answering:
    """A genai client stub that always gives the same reply."""

    def __init__(self, reply: str) -> None:
        text = reply

        class _Models:
            @staticmethod
            def generate_content(**_: object) -> object:
                return type("Response", (), {"text": text})()

        self.models = _Models()


# --- the retry loop ---------------------------------------------------------------------------


def test_a_refused_picture_sends_the_resolver_to_the_next_candidate(tmp_path: Path) -> None:
    """The first picture scores best on its title and is of the wrong thing. The question
    should still end up with a picture — the next one on the shortlist."""
    checker = _ChecksInOrder([False, True])
    resolver = PictureResolver(
        tmp_path,
        [_Offering([_shot("Toothbrush tooth"), _shot("Canine tooth diagram")])],
        _StubHttp(),
        check=checker,
    )
    path = asyncio.run(resolver.resolve("a canine tooth"))
    assert path is not None
    assert path.exists()
    # Both were looked at: the first refused, the second kept.
    assert checker.asked == 2


def test_every_candidate_being_refused_falls_through_to_generation(tmp_path: Path) -> None:
    generated = tmp_path / "drawn.png"
    generated.write_bytes(b"drawn")
    resolver = PictureResolver(
        tmp_path,
        [_Offering([_shot("Toothbrush tooth"), _shot("Toothpaste tooth")])],
        _StubHttp(),
        generator=_Generator(generated),
        check=_ChecksInOrder([False, False]),
    )
    assert asyncio.run(resolver.resolve("a canine tooth")) == generated


def test_with_no_checker_the_best_scoring_candidate_is_kept(tmp_path: Path) -> None:
    resolver = PictureResolver(tmp_path, [_Offering([_shot("Canine tooth")])], _StubHttp())
    assert asyncio.run(resolver.resolve("a canine tooth")) is not None


def _shot(title: str) -> Candidate:
    return Candidate(
        url=f"https://example.test/{title.replace(' ', '_')}.jpg",
        source="test",
        title=title,
        licence=Licence(code="pd"),
        width=400,
        height=300,
        mime="image/jpeg",
    )


class _Offering:
    name = "test"

    def __init__(self, candidates: list[Candidate]) -> None:
        self._candidates = candidates

    async def search(self, subject: str, *, limit: int = 8) -> list[Candidate]:
        return list(self._candidates)


class _ChecksInOrder:
    """Answers the given verdicts in turn, and counts how many times it was asked."""

    def __init__(self, verdicts: list[bool]) -> None:
        self._verdicts = list(verdicts)
        self.asked = 0

    async def shows(self, blob: bytes, mime: str, subject: str) -> bool:
        self.asked += 1
        return self._verdicts.pop(0) if self._verdicts else True


class _Generator:
    def __init__(self, path: Path) -> None:
        self._path = path

    async def ensure(self, subject: str, context: str = "") -> Path:
        return self._path


class _StubHttp:
    """Enough of httpx.AsyncClient for the download: every URL returns the same bytes."""

    def stream(self, method: str, url: str, **kwargs: object) -> _StubStream:
        return _StubStream()


class _StubStream:
    async def __aenter__(self) -> _StubStream:
        return self

    async def __aexit__(self, *_: object) -> None:
        return None

    def raise_for_status(self) -> None:
        return None

    async def aiter_bytes(self):
        yield b"some image bytes"
