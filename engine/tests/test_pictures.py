"""Where a teacher's own pictures land, and that the same sheet always lands them in the
same place (#245)."""

from __future__ import annotations

from typing import Any

from app.core.render.pictures import mascot_of, scatter

BLOCKS: list[dict[str, Any]] = [
    {"id": "short-questions", "kind": "short-questions", "images": True},
    {"id": "picture-question", "kind": "picture-question", "images": True},
    {"id": "word-problem", "kind": "word-problem", "images": True},
    {"id": "challenge", "kind": "challenge", "images": True},
]


def picture(url: str, **rest: Any) -> dict[str, Any]:
    return {"url": url, **rest}


def test_nothing_to_place_is_not_an_error() -> None:
    assert scatter(None, BLOCKS) == {}
    assert scatter([], BLOCKS) == {}
    assert scatter([picture("a.png")], []) == {}


def test_a_picture_lands_on_a_block_and_only_one_each() -> None:
    placed = scatter([picture("a.png"), picture("b.png")], BLOCKS, seed="sheet-1")
    assert len(placed) == 2
    # Two blocks, two pictures: never both in the same place.
    assert len({p.url for p in placed.values()}) == 2


def test_the_same_sheet_always_places_them_the_same() -> None:
    # A teacher who checked one copy and printed thirty should get thirty of what they checked.
    pictures = [picture("a.png"), picture("b.png"), picture("c.png")]
    first = scatter(pictures, BLOCKS, seed="sheet-1")
    again = scatter(pictures, BLOCKS, seed="sheet-1")
    assert {k: v.url for k, v in first.items()} == {k: v.url for k, v in again.items()}


def test_a_different_sheet_may_arrange_them_differently() -> None:
    pictures = [picture(f"{letter}.png") for letter in "abcd"]
    one = {k: v.url for k, v in scatter(pictures, BLOCKS, seed="sheet-1").items()}
    two = {k: v.url for k, v in scatter(pictures, BLOCKS, seed="sheet-2").items()}
    # Both are complete arrangements; they just need not be the same one.
    assert len(one) == len(two) == 4


def test_a_pinned_picture_goes_where_it_was_pinned() -> None:
    placed = scatter(
        [picture("trophy.png", block_kind="challenge"), picture("star.png")],
        BLOCKS,
        seed="sheet-1",
    )
    assert placed["challenge"].url == "trophy.png"
    assert "star.png" in {p.url for p in placed.values()}


def test_a_block_that_said_no_to_pictures_gets_none() -> None:
    # #242 lets a school switch pictures off for a block; that has to mean theirs too.
    blocks = [dict(block, images=block["kind"] != "challenge") for block in BLOCKS]
    placed = scatter([picture(f"{n}.png") for n in range(4)], blocks, seed="sheet-1")
    assert "challenge" not in placed
    assert len(placed) == 3


def test_more_pictures_than_blocks_simply_leaves_some_out() -> None:
    # Squeezing two into a block, or spilling onto a second page, would both be worse.
    placed = scatter([picture(f"{n}.png") for n in range(10)], BLOCKS, seed="sheet-1")
    assert len(placed) == len(BLOCKS)


def test_the_mascot_is_kept_out_of_the_blocks() -> None:
    pictures = [picture("panda.png", role="mascot"), picture("star.png")]
    placed = scatter(pictures, BLOCKS, seed="sheet-1")
    assert "panda.png" not in {p.url for p in placed.values()}

    found = mascot_of(pictures)
    assert found is not None
    assert found.url == "panda.png"
    assert mascot_of([picture("star.png")]) is None


def test_alignment_and_alt_travel_with_the_picture() -> None:
    placed = scatter(
        [picture("star.png", block_kind="challenge", align="left", alt="A gold star")],
        BLOCKS,
        seed="sheet-1",
    )
    assert placed["challenge"].align == "left"
    assert placed["challenge"].alt == "A gold star"


def test_a_pinned_picture_lands_on_one_panel_only() -> None:
    """A sheet may have four short-questions panels; the picture was given to one (#263).

    Pinning keyed off the kind, and the renderer looked the picture up by kind too, so one
    upload printed in every panel that classified the same way.
    """
    sheet = [
        {"id": "warm-up", "kind": "short-questions", "images": True},
        {"id": "now-try", "kind": "short-questions", "images": True},
        {"id": "think", "kind": "short-questions", "images": True},
    ]
    placed = scatter([picture("star.png", block_id="now-try")], sheet, seed="sheet-1")
    assert list(placed) == ["now-try"]


def test_an_older_pin_by_kind_still_means_the_first_of_them() -> None:
    """Templates saved before blocks could repeat pinned by kind, and must keep working."""
    sheet = [
        {"id": "warm-up", "kind": "short-questions", "images": True},
        {"id": "now-try", "kind": "short-questions", "images": True},
    ]
    placed = scatter([picture("star.png", block_kind="short-questions")], sheet, seed="sheet-1")
    assert list(placed) == ["warm-up"]
