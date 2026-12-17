"""Maths answer verification with sympy.

For each item that declares a maths expression (``item.extra["expression"]``) the validator
computes the answer and compares it with the declared one: arithmetic and algebraic
expressions are evaluated or simplified; equations (``… = …``) are solved and **every** root must
be declared (``x = 2 or x = -3``); numeric comparison uses a tolerance, or the precision of the
declared answer when it is rounded (``4.24`` for ``2 + sqrt(5)``); a sentence containing exactly
one number is compared by that number; a trailing unit on both sides must agree. Anything sympy
cannot parse is advisory (a human should look), a verified wrong answer is blocking.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from typing import Any

from app.core.pipeline.types import Finding, Item

_UNIT = re.compile(r"^\s*(?P<num>[-+]?[\d.,/ ]+(?:e[-+]?\d+)?)\s*(?P<unit>[a-zA-Z°%²³/]+)?\s*$")
_ROOT_SPLIT = re.compile(r"\s*(?:,|;|\bor\b|\band\b)\s*", re.I)
_ASSIGN = re.compile(r"^\s*[a-zA-Z]\s*=\s*")
_NUMBER_IN_TEXT = re.compile(r"[-+]?\d[\d,]*(?:\.\d+)?")
# Units a worksheet answer may carry; stripped from the expression before evaluation.
_UNITS = ("mm", "cm", "km", "m", "kg", "g", "ml", "l", "s", "h", "min", "%", "°")
_UNIT_TOKEN = re.compile(
    r"(?<![A-Za-z])(" + "|".join(re.escape(u) for u in _UNITS) + r")(?![A-Za-z])"
)
# Typographic operators the model (or a teacher) may type; code points spelled out for clarity.
_UNICODE_OPERATORS = {chr(0xD7): "*", chr(0xF7): "/", chr(0x2212): "-"}


def maths_answers(items: Sequence[Item], *, tolerance: float = 1e-6) -> list[Finding]:
    findings: list[Finding] = []
    for item in items:
        expression = item.extra.get("expression")
        if not expression or item.answer is None:
            continue
        try:
            outcome = verify(str(expression), item.answer, tolerance=tolerance)
        except MathsParseError as exc:
            not_scalar = isinstance(exc, MathsNotScalarError)
            findings.append(
                Finding(
                    severity="advisory",
                    code="MATHS_NOT_SCALAR" if not_scalar else "MATHS_UNVERIFIED",
                    message=f"could not verify: {exc}",
                    item_ref=item.ref,
                    validator="maths",
                )
            )
            continue
        if not outcome.ok:
            findings.append(
                Finding(
                    severity="blocking",
                    code="MATHS_WRONG_ANSWER",
                    message=f"declared {item.answer!r}, computed {outcome.computed!r}",
                    item_ref=item.ref,
                    suggestion=f"answer should be {outcome.computed}",
                    validator="maths",
                )
            )
    return findings


class MathsParseError(ValueError):
    pass


class MathsNotScalarError(MathsParseError):
    """The expression parsed, but to something this verifier has no opinion about.

    A column vector, a coordinate pair, a list. That is not a mistake by the model and not a
    wrong answer — it is a question a scalar verifier cannot mark, which is a different thing
    from an expression that will not parse. Worth its own type because the worksheet validator
    refuses the second and must not refuse the first: no GCSE vectors sheet can ever be
    produced if "I cannot check this" counts as "this is wrong".
    """


class Outcome:
    __slots__ = ("computed", "ok")

    def __init__(self, ok: bool, computed: str) -> None:
        self.ok = ok
        self.computed = computed


def verify(expression: str, declared: str, *, tolerance: float = 1e-6) -> Outcome:
    """Computes ``expression`` and compares with ``declared``. Raises on unparseable input."""
    import sympy
    from sympy.parsing.sympy_parser import (
        convert_xor,
        implicit_multiplication_application,
        parse_expr,
        standard_transformations,
    )

    transformations = (*standard_transformations, implicit_multiplication_application, convert_xor)

    def parse(text: str) -> Any:
        cleaned = _normalise(text)
        try:
            parsed = parse_expr(cleaned, transformations=transformations, evaluate=True)
        except Exception as exc:  # sympy raises many different classes
            raise MathsParseError(f"{text!r}: {type(exc).__name__}") from exc
        # `parse_expr` hands back a plain Python container for anything that is not one scalar
        # expression: "(3, -2)" parses to a tuple, not a sympy object. Everything below here
        # expects a sympy expression — `.free_symbols`, `simplify`, `solve` — so a column
        # vector or a coordinate pair left through an AttributeError that nothing caught,
        # taking the whole validation step with it and failing every GCSE vectors sheet.
        #
        # It is not a bad expression, it is one this verifier cannot check: a scalar verifier
        # has nothing to say about a vector. That is what MathsParseError means here, and the
        # caller turns it into an advisory "unverified" rather than a rejection, leaving the
        # answer to the critic.
        if not isinstance(parsed, sympy.Basic):
            raise MathsNotScalarError(f"{text!r}: not a single value ({type(parsed).__name__})")
        return parsed

    # Several expressions crammed into one field — "4; q+5=2; 4+x=1" — is the same situation as
    # a vector: the question has more than one result and there is no single arithmetic to check
    # it against. Caught before parsing, because sympy reports it as a SyntaxError, which is
    # indistinguishable from an expression that is simply malformed and *should* be refused.
    if ";" in expression:
        raise MathsNotScalarError(f"{expression!r}: several expressions, not one value")

    declared_clean = declared.strip()
    if "=" in expression:
        left, right = expression.split("=", 1)
        symbols = sorted(parse(left).free_symbols | parse(right).free_symbols, key=str)
        if not symbols:
            raise MathsParseError("equation has no unknown")
        roots = sympy.solve(sympy.Eq(parse(left), parse(right)), symbols[0])
        computed = sorted(_to_float(r) for r in roots if r.is_real is not False)
        declared_parts = [
            _ASSIGN.sub("", part) for part in _ROOT_SPLIT.split(declared_clean) if part.strip()
        ]
        declared_roots = sorted(
            (_to_float(parse(part)), part) for part in declared_parts if part.strip()
        )
        ok = len(computed) == len(declared_roots) and all(
            _matches(a, b, text, tolerance)
            for a, (b, text) in zip(computed, declared_roots, strict=True)
        )
        return Outcome(ok, " or ".join(f"{symbols[0]} = {_fmt(r)}" for r in computed))

    match = _UNIT.match(declared_clean)
    if match is None:
        # A sentence around one number ("The second school, with 3,546 pupils") is that number.
        numbers = _NUMBER_IN_TEXT.findall(declared_clean)
        if len(numbers) == 1:
            match = _UNIT.match(numbers[0])
    declared_unit = (match.group("unit") or "").strip() if match else ""
    declared_number = match.group("num") if match else declared_clean
    expression_units = sorted(set(_UNIT_TOKEN.findall(expression)))
    if expression_units:
        expression = _UNIT_TOKEN.sub("", expression)
    value = parse(expression)
    if declared_unit and expression_units and declared_unit not in expression_units:
        return Outcome(False, f"{_fmt(_to_float(value))} {expression_units[0]}")

    if value.free_symbols:
        target = parse(declared_number)
        if not target.free_symbols:
            raise MathsParseError("expression has unknowns but the answer is a number")
        # Algebraic: compare simplified forms.
        ok = sympy.simplify(value - target) == 0
        return Outcome(bool(ok), str(sympy.simplify(value)))

    computed_value = _to_float(value)
    try:
        declared_value = _to_float(parse(declared_number))
    except MathsParseError:
        return Outcome(False, _fmt(computed_value))
    ok = _matches(computed_value, declared_value, declared_number, tolerance)
    return Outcome(ok, _fmt(computed_value) + (f" {declared_unit}" if declared_unit else ""))


_DECIMALS = re.compile(r"^\s*[-+]?\d[\d,]*\.(\d+)\s*$")


def _matches(computed: float, declared: float, declared_text: str, tolerance: float) -> bool:
    """Exact within tolerance, or equal once ``computed`` is rounded to the declared decimals."""
    if abs(computed - declared) <= tolerance * max(1.0, abs(computed)):
        return True
    decimals = _DECIMALS.match(declared_text)
    if decimals is None:
        return False
    places = len(decimals.group(1))
    return abs(round(computed, places) - declared) <= 10.0 ** -(places + 3)


def _normalise(text: str) -> str:
    for source, target in _UNICODE_OPERATORS.items():
        text = text.replace(source, target)
    text = text.strip().replace("^", "**")
    text = text.replace("\\times", "*").replace("\\div", "/").replace("\\cdot", "*")
    text = re.sub(r"\\frac\{([^}]*)\}\{([^}]*)\}", r"((\1)/(\2))", text)
    text = re.sub(r"\\sqrt\{([^}]*)\}", r"sqrt(\1)", text)
    text = text.replace("{", "(").replace("}", ")").replace("$", "")
    text = text.replace(",", "") if re.fullmatch(r"[\d,]+(\.\d+)?", text) else text
    return text


def _to_float(value: Any) -> float:
    """The number this expression comes to, or `MathsParseError` if it is not one.

    Anything sympy hands back that is not a number has to leave by that door. It was catching
    only `TypeError` and `ValueError`, so an expression written as an **equation** — `24 = 2*(8+4)`,
    which sympify turns into `BooleanTrue` — raised `AttributeError` from `evalf` instead, and
    that went all the way up: a Year 4 perimeter test died with a 500 and the learner was told
    "the engine hit an unexpected error" (#1125).

    `maths_answers` already treats a parse failure as an advisory finding and carries on, which
    is the right outcome. One unverifiable expression is a question the critic looks at harder,
    not a tool that stops working.
    """
    import sympy

    try:
        return float(sympy.N(value))
    except (TypeError, ValueError, AttributeError, OverflowError) as exc:
        raise MathsParseError(f"not a real number: {value}") from exc


def _fmt(value: float) -> str:
    if abs(value - round(value)) < 1e-9:
        return str(round(value))
    return f"{value:.6g}"
