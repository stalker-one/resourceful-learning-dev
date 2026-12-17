"""A vector answer must not take the whole sheet down with it.

Every GCSE Maths "Vectors" worksheet failed, on attempt after attempt. It was not a validator
disagreeing with the model: `verify()` crashed. Sympy's `parse_expr` returns a plain Python
tuple for "(3, -2)" rather than a sympy object, and the code below it reaches for
`.free_symbols`. Only `MathsParseError` was caught, so the `AttributeError` escaped the
validator, escaped the validate step, and failed the job.

A scalar verifier has nothing to say about a vector. That is "unverified", not "wrong", and
certainly not "crash" — so it becomes an advisory finding and the critic judges the answer.
"""

from __future__ import annotations

import pytest

from app.core.pipeline.types import Item
from app.core.validators.maths import (
    MathsNotScalarError,
    MathsParseError,
    maths_answers,
    verify,
)


@pytest.mark.parametrize(
    "expression",
    [
        "4; q+5=2; 4+x=1",  # several results crammed into one field
        "(3, -2)",  # a column vector written as a pair
        "(1,2)+(3,4)",  # adding two vectors
        "[1, 2]",  # the same thing in brackets
        "(0, 0)",
    ],
)
def test_a_vector_is_unverifiable_rather_than_a_crash(expression: str) -> None:
    with pytest.raises(MathsNotScalarError):
        verify(expression, "(4, 6)")


def test_the_scalar_verifier_still_does_its_job() -> None:
    assert verify("3/4*24", "18").ok
    assert not verify("2+2", "5").ok


def test_a_vectors_question_becomes_advisory_and_the_sheet_survives() -> None:
    """What the pipeline sees: one finding, advisory, so nothing blocks and nothing is lost."""
    items = [
        Item(
            ref="q1",
            stem="Add the vectors.",
            answer="(4, 6)",
            extra={"expression": "(1,2)+(3,4)"},
        ),
        Item(ref="q2", stem="Work out 3/4 of 24.", answer="18", extra={"expression": "3/4*24"}),
    ]
    findings = maths_answers(items)
    assert [f.code for f in findings] == ["MATHS_NOT_SCALAR"]
    assert findings[0].severity == "advisory"
    assert findings[0].item_ref == "q1"


def test_a_wrong_scalar_answer_is_still_blocking() -> None:
    """The guard must not have turned the verifier into a rubber stamp."""
    items = [Item(ref="q1", stem="2 + 2?", answer="5", extra={"expression": "2+2"})]
    findings = maths_answers(items)
    assert [f.code for f in findings] == ["MATHS_WRONG_ANSWER"]
    assert findings[0].severity == "blocking"


def test_genuine_nonsense_is_still_refused() -> None:
    """The exemptions are for answers this verifier cannot mark, not for a broken expression."""
    with pytest.raises(MathsParseError) as caught:
        verify("%%%", "7")
    assert not isinstance(caught.value, MathsNotScalarError)
