"""The maths checker must never take a tool down with it (#1125).

`maths_answers` is advisory by design: an expression it cannot verify becomes a finding the
critic looks at, and the question carries on. That contract only holds if everything sympy can
throw leaves through `MathsParseError`.

It did not. `_to_float` caught `TypeError` and `ValueError`, so an expression written as an
**equation** — `24 = 2*(8+4)`, which sympify turns into a boolean rather than a number — raised
`AttributeError` from `evalf` and went all the way up. A Year 4 perimeter test came back as a 500
and the learner was told "the engine hit an unexpected error", with nothing to do about it.

Found by starting a real test on KS2 · Year 4 · Calculating perimeter, not by a test.
"""

from __future__ import annotations

import pytest
import sympy

from app.core.pipeline import Item
from app.core.validators.maths import MathsParseError, _to_float, maths_answers


@pytest.mark.parametrize(
    "value",
    [
        sympy.true,
        sympy.false,
        sympy.sympify("x > 3"),
        sympy.sympify("Eq(2, 2)"),
    ],
)
def test_a_non_number_leaves_as_a_parse_error(value: object) -> None:
    """Whatever sympy hands back that is not a number uses the one documented exit."""
    with pytest.raises(MathsParseError):
        _to_float(value)


def test_an_equation_is_an_advisory_finding_not_a_crash() -> None:
    """The shape that took Test Me down: `expression` written as an equation.

    The model is asked for the arithmetic an answer comes from — `2*(8+4)` — and sometimes writes
    the whole equation instead. That is a question worth a second look, not a reason to refuse
    the learner a test.
    """
    items = [
        Item(
            ref="q1",
            stem="Perimeter of a 8 cm by 4 cm rectangle?",
            answer="24",
            extra={"expression": "24 = 2*(8+4)"},
        ),
    ]

    findings = maths_answers(items)

    assert [f.severity for f in findings] == ["advisory"]
    assert findings[0].code in {"MATHS_UNVERIFIED", "MATHS_NOT_SCALAR"}


def test_arithmetic_it_can_check_is_still_checked() -> None:
    """The guard must not turn the checker off: a wrong answer still blocks."""
    right = maths_answers([Item(ref="q1", stem="", answer="24", extra={"expression": "2*(8+4)"})])
    wrong = maths_answers([Item(ref="q2", stem="", answer="26", extra={"expression": "2*(8+4)"})])

    assert right == []
    assert [f.code for f in wrong] == ["MATHS_WRONG_ANSWER"]
