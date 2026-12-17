"""No half-width block is left with an empty half beside it (#290)."""

from __future__ import annotations

from app.core.render import pack


def spans(entries: list[dict[str, str]]) -> list[str]:
    return [entry["span"] for entry in entries]


def row(*widths: str) -> list[dict[str, str]]:
    return [{"kind": f"b{index}", "span": width} for index, width in enumerate(widths)]


def test_a_pair_of_halves_is_left_alone() -> None:
    assert spans(pack(row("half", "half"))) == ["half", "half"]
    assert spans(pack(row("half", "half", "half", "half"))) == ["half"] * 4


def test_a_half_with_nobody_beside_it_takes_the_row() -> None:
    # The gap this leaves reads as something missing rather than as a layout.
    assert spans(pack(row("half"))) == ["full"]
    assert spans(pack(row("half", "half", "half"))) == ["half", "half", "full"]


def test_a_full_block_ends_the_row_it_interrupts() -> None:
    # The half before it was waiting for a neighbour that a whole-row block cannot be.
    assert spans(pack(row("half", "full", "half", "half"))) == ["full", "full", "half", "half"]
    assert spans(pack(row("full", "half"))) == ["full", "full"]


def test_full_blocks_are_untouched() -> None:
    assert spans(pack(row("full", "full", "full"))) == ["full"] * 3


def test_the_order_never_changes() -> None:
    # Widening a block is not a reason to move it: a teacher placed these in this order.
    packed = pack(row("half", "full", "half"))
    assert [entry["kind"] for entry in packed] == ["b0", "b1", "b2"]


def test_a_one_column_sheet_has_no_halves_to_pair() -> None:
    assert spans(pack(row("half", "half"), columns=1)) == ["full", "full"]


def test_nothing_in_nothing_out() -> None:
    assert pack([]) == []


def test_the_caller_keeps_its_own_entries() -> None:
    # `pack` answers with new dicts, so a caller that reuses its list is not surprised later.
    original = row("half")
    packed = pack(original)
    assert original[0]["span"] == "half"
    assert packed[0]["span"] == "full"
