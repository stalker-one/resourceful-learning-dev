"""Server-side maths for printed output: LaTeX → MathML → SVG with ziamath (pure Python, STIX
glyph paths embedded in the SVG, so a PDF needs no maths fonts and no JavaScript runtime).

Two inputs are accepted. Explicit delimiters — ``$…$`` or ``\\(…\\)`` — typeset exactly what is
inside. A question flagged ``latex`` whose stem is plain text ("Solve x^2 - 7x + 12 = 0, giving
your answers to 2 decimal places.") has its maths runs found heuristically: maximal sequences of
numbers, single-letter variables, operators and powers, which are converted to LaTeX (``^2`` →
``^{2}``, ``*`` → ``\\times``, ``sqrt(x)`` → ``\\sqrt{x}``, ``cm^2`` → ``\\mathrm{cm}^{2}``) and
typeset; the words around them stay text. Anything the typesetter rejects falls back to the
escaped source in a ``<code>`` so a bad expression never breaks a page.
"""

from __future__ import annotations

import html
import re
from functools import lru_cache

from markupsafe import Markup

_EXPLICIT = re.compile(r"\\\((.+?)\\\)|\$(.+?)\$", re.S)
_TRAILING_PUNCT = re.compile(r"([,.;:?!]+)$")
_FUNCTIONS = ("sqrt", "sin", "cos", "tan", "log", "ln", "pi")
_UNITS = ("mm", "cm", "km", "m", "kg", "g", "ml", "l", "cl", "s", "h", "min", "mph", "kmh")
# Typographic operators, by code point so they cannot be confused with letters in the source.
_TIMES, _DIV, _PM, _SQRT = chr(0xD7), chr(0xF7), chr(0xB1), chr(0x221A)
_LE, _GE, _NE = chr(0x2264), chr(0x2265), chr(0x2260)
_SYMBOLS = _TIMES + _DIV + _PM + _SQRT + _LE + _GE + _NE
_OPERATORS = {"+", "-", "=", "*", "/", "<", ">", "<=", ">=", "!=", *_SYMBOLS}
# A token that can be part of a maths run: digits, one letter, operators, powers, brackets.
_MATHY = re.compile(r"^[A-Za-z0-9\^\+\-\*/=\(\)\.<>,%£$" + _SYMBOLS + r"]+$")
_LETTERS = re.compile(r"(?<![\\A-Za-z])[A-Za-z]+")
_SIGNAL = re.compile(r"[\^=+*/<>" + _SYMBOLS + r"]|\d\s*[a-zA-Z]|\(")
_MATH_CHARS = re.compile(r"[\d\^=+\-*/()<>" + _SYMBOLS + r"]")
# Models sometimes bold a term Markdown-style; print it bold rather than with literal asterisks.
_BOLD = re.compile(r"\*\*(?=\S)(.+?)(?<=\S)\*\*")


def render_maths(text: str, *, latex: bool = False, size: float = 14.0) -> Markup:
    """HTML for ``text`` with its maths typeset as inline SVG; everything else escaped."""
    if not text:
        return Markup("")
    if "$" in text or "\\(" in text:
        parts: list[str] = []
        last = 0
        for match in _EXPLICIT.finditer(text):
            parts.append(html.escape(text[last : match.start()]))
            parts.append(_svg(match.group(1) or match.group(2) or "", size))
            last = match.end()
        parts.append(html.escape(text[last:]))
        return Markup(_bold("".join(parts)))
    if not latex:
        return Markup(_bold(html.escape(text)))
    return Markup(_bold("".join(_typeset_runs(text, size))))


def _bold(rendered: str) -> str:
    return _BOLD.sub(r"<strong>\1</strong>", rendered)


def plain_to_latex(run: str) -> str:
    """Calculator-style maths (``x^2 - 5x + 6 = 0``, ``3/4 * 24``, ``40 cm^2``) → LaTeX."""
    out = run.strip()
    out = out.replace("<=", r"\le ").replace(">=", r"\ge ").replace("!=", r"\ne ")
    out = out.replace(_LE, r"\le ").replace(_GE, r"\ge ").replace(_NE, r"\ne ")
    out = out.replace("+-", r"\pm ").replace(_PM, r"\pm ")
    out = out.replace(_TIMES, r"\times ").replace("*", r"\times ").replace(_DIV, r"\div ")
    out = re.sub(r"sqrt\(([^()]*)\)", r"\\sqrt{\1}", out)
    out = re.sub(_SQRT + r"\(?([0-9A-Za-z.]+)\)?", r"\\sqrt{\1}", out)
    out = re.sub(r"\^\(([^()]*)\)", r"^{\1}", out)
    out = re.sub(r"\^([0-9A-Za-z.]+)", r"^{\1}", out)
    # a/b with simple sides → a fraction
    out = re.sub(r"(?<![\w}])(\d+|[a-zA-Z])/(\d+|[a-zA-Z])(?![\w{])", r"\\frac{\1}{\2}", out)
    # multi-letter words left over are units or functions: upright
    out = _LETTERS.sub(_upright, out)
    return out


def _upright(match: re.Match[str]) -> str:
    word = match.group(0)
    if len(word) == 1:
        return word
    if word in _FUNCTIONS:
        return f"\\{word}" if word != "pi" else r"\pi"
    return f"\\,\\mathrm{{{word}}}"


def _typeset_runs(text: str, size: float) -> list[str]:
    """Splits ``text`` into word / maths segments and typesets the maths runs."""
    segments: list[tuple[str, str]] = []  # (kind, text) with kind in {"text", "math"}

    def add(kind: str, piece: str) -> None:
        if not piece:
            return
        if segments and segments[-1][0] == kind:
            segments[-1] = (kind, segments[-1][1] + piece)
        else:
            segments.append((kind, piece))

    for match in re.finditer(r"\S+|\s+", text):
        token = match.group(0)
        if token.isspace():
            # Whitespace joins whatever it is between; it is settled when the next token comes.
            add(segments[-1][0] if segments else "text", token)
            continue
        core, punct = token, ""
        trailing = _TRAILING_PUNCT.search(token)
        if trailing and not re.search(r"\d\.\d*$", token):
            core, punct = token[: trailing.start()], trailing.group(1)
        if core and _MATHY.match(core) and _is_math_token(core):
            add("math", core)
            add("text", punct)
        else:
            # A word ends a run; the space before it belongs to the text side.
            if segments and segments[-1][0] == "math" and segments[-1][1].endswith(" "):
                whole = segments[-1][1]
                run = whole.rstrip(" ")
                segments[-1] = ("math", run)
                add("text", whole[len(run) :])
            add("text", token)

    out: list[str] = []
    for kind, piece in segments:
        if kind == "math":
            run = piece.strip()
            trailing_space = piece[len(piece.rstrip()) :]
            if _SIGNAL.search(run):
                out.append(_svg(plain_to_latex(run), size))
            else:
                out.append(html.escape(run))
            out.append(trailing_space)
        else:
            out.append(html.escape(piece))
    return out


def _is_math_token(token: str) -> bool:
    letters = _LETTERS.findall(token)
    for word in letters:
        if len(word) > 1 and word not in _FUNCTIONS and word not in _UNITS:
            return False
    if token in _OPERATORS:
        return True
    return bool(_MATH_CHARS.search(token)) or len(token) == 1


@lru_cache(maxsize=2048)
def _svg(tex: str, size: float) -> str:
    try:
        from ziamath.zmath import Latex

        maths = Latex(tex, size=size)
        svg = maths.svg()
        offset = maths.getyofst()
    except Exception:  # ziamath raises many classes for unsupported input
        return f'<code class="m-plain">{html.escape(tex)}</code>'
    svg = svg.replace("<svg ", '<svg class="m-svg" role="img" ', 1)
    return f'<span class="m" style="vertical-align:{offset:.1f}px">{svg}</span>'


__all__ = ["plain_to_latex", "render_maths"]
