"""A table the pupil can actually fill in (#402 follow-on).

`TABLE_NOTHING_TO_DO` exists to catch a table printed with every cell already filled: there is
nothing for the pupil to do. The check asked whether the exact string `"_"` was one of the
cells, which is true of `(3,2)|_` and false of `(3,2) | _`.

So a model writing the table the readable way had its work rejected — and the repair round
rewrote it the readable way as well, so it could never pass. Every GCSE Vectors sheet failed on
this once the crash in the maths verifier was out of the way.
"""

from __future__ import annotations

import pytest

from app.tools.worksheet_builder.validator import _has_a_gap


@pytest.mark.parametrize(
    "row",
    [
        "(3,2) | _",  # a space before the gap, which is how a model writes it
        "a | _ | c",  # and spaces either side
        "(3,2)|_",  # no spaces at all
        "x | ___ | y",  # a wider gap to write in
        "  _  |  value  ",
    ],
)
def test_a_cell_left_for_the_pupil_is_recognised_however_it_is_spaced(row: str) -> None:
    assert _has_a_gap(row)


@pytest.mark.parametrize(
    "row",
    [
        "Vector | Translation",  # a header row
        "a | b | c",  # everything filled in
        "done | finished",
        "a | _b | c",  # a word that happens to start with an underscore is not a gap
        "",
    ],
)
def test_a_table_with_nothing_left_to_do_is_still_caught(row: str) -> None:
    assert not _has_a_gap(row)
