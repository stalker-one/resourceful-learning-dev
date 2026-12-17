"""Small SVG figures a question can declare (``figure: {kind, params}``), drawn without any
external library so they print crisply and identically in HTML and PDF. Colours and strokes
are presentation attributes, not CSS: WeasyPrint does not apply stylesheet ``fill``/``stroke``
to inline SVG.

Secondary kinds: ``rectangle`` (width/height labels), ``triangle`` (right-angled;
base/height/hypotenuse labels), ``line`` (``y = mx + c`` on axes), ``quadratic``
(``y = ax² + bx + c`` on axes) and ``bars`` (a labelled bar chart).

Primary kinds, which is what a KS1 or KS2 sheet is mostly made of: ``ten_frame``, ``counters``
(count the pictures), ``array`` (rows by columns), ``number_line`` (with optional jumps),
``fraction_bar``, ``fraction_circle``, ``clock`` and ``shape`` (a named regular polygon).

Unknown kinds render nothing rather than break the page.
"""

from __future__ import annotations

import base64
import html
import math
from pathlib import Path
from typing import Any, Literal

from markupsafe import Markup
from pydantic import BaseModel, Field

from app.core.render.svg import CleanSvg, sanitise
from app.core.schemas.figure import FigureKind, QuestionFigure

_INK = "#0b1220"
_MUTED = "#64748b"
_ACCENT = "#2f6bb3"
_SHAPE = f'fill="none" stroke="{_INK}" stroke-width="1.4"'
#: A plain shape — a square to name, a triangle to count the sides of — carries a wash of the
#: sheet's accent so a page of them is not a page of black outlines (#402). Deliberately NOT
#: used for fractions, number lines or angles: a tint across a fraction circle would read as
#: shading, and the shading is the question. Kept light so it survives a mono printer.
_SOLID = f'fill="{_ACCENT}" fill-opacity="0.16" stroke="{_INK}" stroke-width="1.4"'
_MARK = f'fill="none" stroke="{_INK}" stroke-width="1"'
_AXIS = f'stroke="{_MUTED}" stroke-width="1"'
_CURVE = f'fill="none" stroke="{_ACCENT}" stroke-width="1.6"'
_BAR = f'fill="{_ACCENT}" fill-opacity="0.85"'
_COUNTER = f'fill="{_ACCENT}" stroke="{_INK}" stroke-width="0.8"'
_EMPTY = f'fill="#ffffff" stroke="{_INK}" stroke-width="0.8"'
_SHADED = f'fill="{_ACCENT}" fill-opacity="0.55" stroke="{_INK}" stroke-width="1"'
_MAX_SIDE = 110  # px; a figure must never push a question onto the next page


class Figure(BaseModel):
    kind: FigureKind
    params: dict[str, Any] = Field(default_factory=dict)
    caption: str | None = None


def render_figure(
    figure: Figure | QuestionFigure | dict[str, Any] | None,
    place: str | None = None,
) -> Markup:
    """Draw a figure given either shape.

    Documents written before #232 carry ``{kind, params}``; the generator now writes the flat
    ``{kind, count: 4}`` spec instead. Both arrive here, and both must keep printing — a stored
    worksheet does not get to stop rendering because the contract moved on.
    """
    if figure is None:
        return Markup("")

    # A drawn figure (#398) wins over any legacy `kind`: the model drew what the question is
    # about, which is the whole point. Sanitising can refuse it, and then nothing is printed —
    # a question with no picture is honest, a question with a picture we could not read is not.
    drawn = _drawn_svg(figure)
    if drawn is not None:
        where = f' data-place="{place}"' if place else ""
        caption = _caption_of(figure)
        tail = f"<figcaption>{html.escape(caption)}</figcaption>" if caption else ""
        return Markup(f'<figure class="fig fig-drawn"{where}>{drawn.markup}{tail}</figure>')

    # A generated picture (#402): the illustrative case, where a child reads the question more
    # easily for seeing a coin or a tooth, but the answer does not turn on counting it. Given
    # to WeasyPrint as a file path, never a URL — the renderer must not make a network call to
    # print a worksheet, and on production the one image fetched over HTTP fails on every sheet.
    pictured = _picture_src(figure)
    if pictured is not None:
        where = f' data-place="{place}"' if place else ""
        alt = html.escape(_alt_of(figure) or "")
        caption = _caption_of(figure)
        tail = f"<figcaption>{html.escape(caption)}</figcaption>" if caption else ""
        return Markup(
            f'<figure class="fig fig-picture"{where}>'
            f'<img src="{html.escape(pictured)}" alt="{alt}" />{tail}</figure>'
        )

    spec = _as_figure(figure)
    if spec is None:
        return Markup("")
    drawer = _DRAWERS.get(spec.kind)
    if drawer is None:
        return Markup("")
    body = drawer(spec.params)
    caption = f"<figcaption>{html.escape(spec.caption)}</figcaption>" if spec.caption else ""
    where = f' data-place="{place}"' if place else ""
    return Markup(f'<figure class="fig fig-{spec.kind}"{where}>{body}{caption}</figure>')


def _field_of(figure: Any, name: str) -> Any:
    """A figure arrives as a model or as the plain dict a stored document holds.

    A stored document is dumped ``by_alias=True``, so its keys are camelCase: the figure that
    was ``picture_path`` on the model is ``picturePath`` in the row the renderer reads back.
    Every other field read here — ``svg``, ``shows``, ``alt``, ``picture``, ``caption`` — is a
    single word and spells the same both ways, which is why this went unnoticed: pictures were
    resolved, stored, and then dropped at render time because the only multi-word name on the
    model was the one name the dict did not have. Both spellings are accepted.
    """
    if isinstance(figure, dict):
        if name in figure:
            return figure.get(name)
        head, _, rest = name.partition("_")
        camel = head + rest.title().replace("_", "") if rest else name
        return figure.get(camel)
    return getattr(figure, name, None)


def _drawn_svg(figure: Any) -> CleanSvg | None:
    return sanitise(_field_of(figure, "svg"))


def _caption_of(figure: Any) -> str:
    value = _field_of(figure, "caption")
    return str(value) if value else ""


def _alt_of(figure: Any) -> str:
    value = _field_of(figure, "alt") or _field_of(figure, "shows") or _field_of(figure, "picture")
    return str(value) if value else ""


#: What a stored picture's first bytes say it is. Checked rather than trusted to the suffix,
#: because the suffix records how we stored it, not what the library sent.
_MAGIC: tuple[tuple[bytes, str], ...] = (
    (bytes([0x89]) + b"PNG", "image/png"),
    (bytes([0xFF, 0xD8, 0xFF]), "image/jpeg"),
    (b"GIF8", "image/gif"),
    (b"RIFF", "image/webp"),
)
#: Past this a picture is not inlined. Nothing we store should come near it — pictures are
#: kept at printing size (`imagery.shrink`) — so this is a backstop, not a budget.
_MAX_INLINE = 2 * 1024 * 1024


def _picture_src(figure: Any) -> str | None:
    """The stored picture, inlined so the same markup works in a browser and in print (#402).

    A ``file://`` URL is the obvious thing here and it was what this did. WeasyPrint reads one
    happily; a browser refuses to, so every fetched picture showed as a broken image in the
    preview while printing correctly in the PDF — the second time in this feature that the two
    renderers disagreed about identical markup.

    Inlining removes the disagreement rather than papering over it: there is one source that
    needs no file access, no static route and no proxy. It is only affordable because pictures
    are stored at the size they print (`imagery.shrink`), which is tens of kilobytes.

    Falls back to the file URL if the picture cannot be read or is implausibly large: that is
    the old behaviour, which at least still prints.
    """
    value = _field_of(figure, "picture_path")
    if not value:
        return None
    text = str(value).strip()
    if not text:
        return None
    if text.startswith(("file://", "http://", "https://", "data:")):
        return text

    path = Path(text)
    try:
        if path.stat().st_size > _MAX_INLINE:
            return path.resolve().as_uri()
        blob = path.read_bytes()
    except OSError:
        return None  # a question with no picture, rather than a broken image on the page
    if not blob:
        return None
    return f"data:{_mime_of(blob, path)};base64,{base64.b64encode(blob).decode('ascii')}"


def _mime_of(blob: bytes, path: Path) -> str:
    for magic, mime in _MAGIC:
        if blob.startswith(magic):
            return mime
    if path.suffix.lower() == ".svg" or blob.lstrip()[:4] in (b"<svg", b"<?xm"):
        return "image/svg+xml"
    return "application/octet-stream"


def _as_figure(figure: Figure | QuestionFigure | dict[str, Any]) -> Figure | None:
    if isinstance(figure, Figure):
        return figure
    if isinstance(figure, QuestionFigure):
        return Figure(kind=figure.kind, params=figure.params(), caption=figure.caption)
    if not isinstance(figure, dict) or not figure.get("kind"):
        return None
    if "params" in figure:
        return Figure.model_validate(figure)
    # Flat spec: everything that is not the kind or the caption is a parameter.
    data = {key: value for key, value in figure.items() if value is not None}
    kind = data.pop("kind")
    caption = data.pop("caption", None)
    return Figure(kind=kind, params=data, caption=caption)


def _svg(width: int, height: int, inner: str) -> str:
    return (
        f'<svg class="fig-svg" xmlns="http://www.w3.org/2000/svg" width="{width}" '
        f'height="{height}" viewBox="0 0 {width} {height}" role="img">{inner}</svg>'
    )


def _label(x: float, y: float, text: Any, anchor: str = "middle") -> str:
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" class="fig-label" '
        f'font-size="11" fill="{_INK}" font-family="DejaVu Sans, Arial, sans-serif">'
        f"{html.escape(str(text))}</text>"
    )


def _rectangle(p: dict[str, Any]) -> str:
    width = _num(p.get("width", 8))
    height = _num(p.get("height", 5))
    scale = _MAX_SIDE / max(width, height, 1)
    w, h = width * scale, height * scale
    x0, y0 = 30, 12
    inner = (
        f'<rect x="{x0}" y="{y0}" width="{w:.1f}" height="{h:.1f}" {_SOLID}/>'
        + _label(x0 + w / 2, y0 + h + 18, p.get("width_label", f"{_fmt(width)} cm"))
        + _label(x0 - 8, y0 + h / 2 + 4, p.get("height_label", f"{_fmt(height)} cm"), "end")
    )
    return _svg(int(x0 + w + 20), int(y0 + h + 26), inner)


def _triangle(p: dict[str, Any]) -> str:
    base = _num(p.get("base", 8))
    height = _num(p.get("height", 6))
    scale = _MAX_SIDE / max(base, height, 1)
    b, h = base * scale, height * scale
    x0, y0 = 40, 12
    points = f"{x0},{y0 + h:.1f} {x0 + b:.1f},{y0 + h:.1f} {x0},{y0}"
    inner = (
        f'<polygon points="{points}" {_SOLID}/>'
        f'<polyline points="{x0},{y0 + h - 12:.1f} {x0 + 12},{y0 + h - 12:.1f} '
        f'{x0 + 12},{y0 + h:.1f}" {_MARK}/>'
        + _label(x0 + b / 2, y0 + h + 18, p.get("base_label", f"{_fmt(base)} cm"))
        + _label(x0 - 8, y0 + h / 2 + 4, p.get("height_label", f"{_fmt(height)} cm"), "end")
        + _label(x0 + b / 2 + 14, y0 + h / 2 - 6, p.get("hypotenuse_label", ""), "start")
    )
    return _svg(int(x0 + b + 40), int(y0 + h + 26), inner)


def _axes(x_range: tuple[float, float], y_range: tuple[float, float]) -> tuple[str, Any]:
    width, height, pad = 220, 150, 26
    x_min, x_max = x_range
    y_min, y_max = y_range

    def to_px(x: float, y: float) -> tuple[float, float]:
        px = pad + (x - x_min) / (x_max - x_min or 1) * (width - 2 * pad)
        py = height - pad - (y - y_min) / (y_max - y_min or 1) * (height - 2 * pad)
        return px, py

    ox, oy = to_px(0, 0)
    ox = min(max(ox, pad), width - pad)
    oy = min(max(oy, pad), height - pad)
    inner = (
        f'<line x1="{pad}" y1="{oy:.1f}" x2="{width - pad}" y2="{oy:.1f}" {_AXIS}/>'
        f'<line x1="{ox:.1f}" y1="{pad}" x2="{ox:.1f}" y2="{height - pad}" {_AXIS}/>'
        + _label(width - pad + 10, oy + 4, "x", "start")
        + _label(ox, pad - 8, "y")
        + _label(pad, oy + 14, _fmt(x_min))
        + _label(width - pad, oy + 14, _fmt(x_max))
        + _label(ox - 6, pad + 4, _fmt(y_max), "end")
        + _label(ox - 6, height - pad + 4, _fmt(y_min), "end")
    )
    return inner, to_px


def _line(p: dict[str, Any]) -> str:
    m, c = _num(p.get("m", 1)), _num(p.get("c", 0))
    x_min, x_max = _num(p.get("x_min", -5)), _num(p.get("x_max", 5))
    ys = [m * x_min + c, m * x_max + c, 0]
    inner, to_px = _axes((x_min, x_max), (min(ys) - 1, max(ys) + 1))
    (x1, y1), (x2, y2) = to_px(x_min, m * x_min + c), to_px(x_max, m * x_max + c)
    inner += f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" {_CURVE}/>'
    return _svg(220, 150, inner)


def _quadratic(p: dict[str, Any]) -> str:
    a, b, c = _num(p.get("a", 1)), _num(p.get("b", 0)), _num(p.get("c", 0))
    x_min, x_max = _num(p.get("x_min", -5)), _num(p.get("x_max", 5))
    steps = 40
    xs = [x_min + (x_max - x_min) * i / steps for i in range(steps + 1)]
    ys = [a * x * x + b * x + c for x in xs]
    inner, to_px = _axes((x_min, x_max), (min(min(ys), 0) - 1, max(max(ys), 0) + 1))
    pairs = (to_px(x, y) for x, y in zip(xs, ys, strict=True))
    points = " ".join(f"{px:.1f},{py:.1f}" for px, py in pairs)
    inner += f'<polyline points="{points}" {_CURVE}/>'
    return _svg(220, 150, inner)


def _bars(p: dict[str, Any]) -> str:
    labels = [str(x) for x in p.get("labels", [])]
    values = [_num(v) for v in p.get("values", [])]
    if not labels or len(labels) != len(values):
        return ""
    width, height, pad = 40 + 44 * len(labels), 140, 22
    top = max(values) or 1
    inner = f'<line x1="{pad}" y1="{height - pad}" x2="{width - 8}" y2="{height - pad}" {_AXIS}/>'
    for i, (label, value) in enumerate(zip(labels, values, strict=True)):
        x = pad + 8 + i * 44
        bar_h = (height - 2 * pad) * value / top
        inner += (
            f'<rect x="{x}" y="{height - pad - bar_h:.1f}" width="28" height="{bar_h:.1f}" '
            f"{_BAR}/>"
            + _label(x + 14, height - pad - bar_h - 4, _fmt(value))
            + _label(x + 14, height - pad + 14, label)
        )
    return _svg(width, height, inner)


def _num(value: Any) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def _fmt(value: float) -> str:
    return str(int(value)) if float(value).is_integer() else f"{value:.2g}"


# --- primary figures ------------------------------------------------------------------------
#
# These are the pictures a KS1 or KS2 question is built around: counters to count, a bar or a
# circle to shade, a number line to jump along. They are deliberately large and plain — a seven
# year old has to read them across the room, and they have to survive a black-and-white printer.


def _ten_frame(p: dict[str, Any]) -> str:
    """A ten frame with `filled` counters, the standard KS1 picture for numbers to ten."""
    filled = max(0, min(int(_num(p.get("filled", 0))), 10))
    cell, pad = 26, 6
    inner = ""
    for index in range(10):
        row, column = divmod(index, 5)
        x = pad + column * cell
        y = pad + row * cell
        inner += f'<rect x="{x}" y="{y}" width="{cell}" height="{cell}" {_EMPTY}/>'
        if index < filled:
            inner += (
                f'<circle cx="{x + cell / 2:.1f}" cy="{y + cell / 2:.1f}" r="{cell * 0.32:.1f}" '
                f"{_COUNTER}/>"
            )
    return _svg(pad * 2 + cell * 5, pad * 2 + cell * 2, inner)


def _counters(p: dict[str, Any]) -> str:
    """`count` objects in rows of five: the "count the pictures" question."""
    count = max(0, min(int(_num(p.get("count", 5))), 20))
    per_row = max(1, min(int(_num(p.get("per_row", 5))), 10))
    radius, gap, pad = 11, 8, 8
    step = radius * 2 + gap
    rows = -(-count // per_row) or 1
    inner = ""
    for index in range(count):
        row, column = divmod(index, per_row)
        cx = pad + radius + column * step
        cy = pad + radius + row * step
        inner += f'<circle cx="{cx}" cy="{cy}" r="{radius}" {_COUNTER}/>'
    width = pad * 2 + min(count, per_row) * step - gap if count else pad * 2
    return _svg(max(width, pad * 2), pad * 2 + rows * step - gap, inner)


def _array(p: dict[str, Any]) -> str:
    """A rows-by-columns array of dots — how multiplication is shown before it is written."""
    rows = max(1, min(int(_num(p.get("rows", 3))), 10))
    columns = max(1, min(int(_num(p.get("columns", 4))), 10))
    radius, gap, pad = 8, 10, 8
    step = radius * 2 + gap
    inner = "".join(
        f'<circle cx="{pad + radius + column * step}" cy="{pad + radius + row * step}" '
        f'r="{radius}" {_COUNTER}/>'
        for row in range(rows)
        for column in range(columns)
    )
    return _svg(pad * 2 + columns * step - gap, pad * 2 + rows * step - gap, inner)


def _number_line(p: dict[str, Any]) -> str:
    """0…`max` with ticks, an optional marked value and optional jumps drawn as arcs."""
    top = max(1, min(int(_num(p.get("max", 10))), 20))
    start = int(_num(p.get("min", 0)))
    mark = p.get("mark")
    jumps = [int(_num(value)) for value in (p.get("jumps") or [])][:6]
    width, pad, y = 260, 20, 54
    span = max(top - start, 1)

    def to_x(value: float) -> float:
        return pad + (value - start) / span * (width - 2 * pad)

    inner = f'<line x1="{pad}" y1="{y}" x2="{width - pad}" y2="{y}" {_SHAPE}/>'
    for value in range(start, top + 1):
        x = to_x(value)
        inner += f'<line x1="{x:.1f}" y1="{y - 5}" x2="{x:.1f}" y2="{y + 5}" {_MARK}/>'
        inner += _label(x, y + 20, value)
    if mark is not None:
        x = to_x(_num(mark))
        inner += f'<circle cx="{x:.1f}" cy="{y}" r="5" {_COUNTER}/>'
    cursor = start
    for jump in jumps:
        x1, x2 = to_x(cursor), to_x(cursor + jump)
        inner += (
            f'<path d="M {x1:.1f} {y - 6} Q {(x1 + x2) / 2:.1f} {y - 30} {x2:.1f} {y - 6}" '
            f"{_CURVE}/>" + _label((x1 + x2) / 2, y - 32, f"+{jump}")
        )
        cursor += jump
    return _svg(width, y + 28, inner)


def _fraction_bar(p: dict[str, Any]) -> str:
    """A bar in `parts` with `shaded` of them filled — the KS2 fraction picture."""
    parts = max(1, min(int(_num(p.get("parts", 4))), 12))
    shaded = max(0, min(int(_num(p.get("shaded", 1))), parts))
    width, height, pad = 180, 40, 6
    cell = (width - pad * 2) / parts
    inner = ""
    for index in range(parts):
        x = pad + index * cell
        style = _SHADED if index < shaded else _EMPTY
        inner += f'<rect x="{x:.1f}" y="{pad}" width="{cell:.1f}" height="{height}" {style}/>'
    return _svg(width, height + pad * 2, inner)


def _fraction_circle(p: dict[str, Any]) -> str:
    """The same fraction as a circle, which is how halves and quarters are first taught."""
    parts = max(1, min(int(_num(p.get("parts", 4))), 12))
    shaded = max(0, min(int(_num(p.get("shaded", 1))), parts))
    size, radius = 110, 46
    cx = cy = size / 2
    inner = ""
    for index in range(parts):
        start = -90 + index * 360 / parts
        end = start + 360 / parts
        x1 = cx + radius * math.cos(math.radians(start))
        y1 = cy + radius * math.sin(math.radians(start))
        x2 = cx + radius * math.cos(math.radians(end))
        y2 = cy + radius * math.sin(math.radians(end))
        large = 1 if 360 / parts > 180 else 0
        style = _SHADED if index < shaded else _EMPTY
        if parts == 1:
            inner += f'<circle cx="{cx}" cy="{cy}" r="{radius}" {style}/>'
        else:
            inner += (
                f'<path d="M {cx} {cy} L {x1:.1f} {y1:.1f} A {radius} {radius} 0 {large} 1 '
                f'{x2:.1f} {y2:.1f} Z" {style}/>'
            )
    return _svg(size, size, inner)


def _clock(p: dict[str, Any]) -> str:
    """An analogue face at `hour`:`minute` — telling the time, KS1 and KS2 measure."""
    hour = _num(p.get("hour", 3)) % 12
    minute = _num(p.get("minute", 0)) % 60
    size, radius = 120, 50
    cx = cy = size / 2
    inner = f'<circle cx="{cx}" cy="{cy}" r="{radius}" {_EMPTY}/>'
    for tick in range(12):
        angle = math.radians(-90 + tick * 30)
        inner += (
            f'<line x1="{cx + (radius - 6) * math.cos(angle):.1f}" '
            f'y1="{cy + (radius - 6) * math.sin(angle):.1f}" '
            f'x2="{cx + radius * math.cos(angle):.1f}" '
            f'y2="{cy + radius * math.sin(angle):.1f}" {_MARK}/>'
        )
    minute_angle = math.radians(-90 + minute * 6)
    hour_angle = math.radians(-90 + (hour + minute / 60) * 30)
    inner += (
        f'<line x1="{cx}" y1="{cy}" x2="{cx + radius * 0.75 * math.cos(minute_angle):.1f}" '
        f'y2="{cy + radius * 0.75 * math.sin(minute_angle):.1f}" '
        f'stroke="{_INK}" stroke-width="1.6" stroke-linecap="round"/>'
        f'<line x1="{cx}" y1="{cy}" x2="{cx + radius * 0.5 * math.cos(hour_angle):.1f}" '
        f'y2="{cy + radius * 0.5 * math.sin(hour_angle):.1f}" '
        f'stroke="{_INK}" stroke-width="2.4" stroke-linecap="round"/>'
        f'<circle cx="{cx}" cy="{cy}" r="2.5" fill="{_INK}"/>'
    )
    return _svg(size, size, inner)


_SHAPE_SIDES = {
    "triangle": 3,
    "square": 4,
    "rectangle": 4,
    "pentagon": 5,
    "hexagon": 6,
    "heptagon": 7,
    "octagon": 8,
    "circle": 0,
}


def _corners(name: str, cx: float, cy: float, radius: float) -> list[tuple[float, float]]:
    """The corners of a named regular polygon, point upwards."""
    sides = _SHAPE_SIDES.get(name, 4)
    return [
        (
            cx + radius * math.cos(math.radians(-90 + index * 360 / sides)),
            cy + radius * math.sin(math.radians(-90 + index * 360 / sides)),
        )
        for index in range(sides)
    ]


def _shape(p: dict[str, Any]) -> str:
    """A named 2-D shape.

    Three questions in one drawing: name the shape, count its sides and corners, and — when
    ``parts`` is given — shade a fraction of it, which is how "shade three quarters of this
    shape" is asked before a child meets the notation.
    """
    name = str(p.get("name", "square")).strip().lower()
    sides = _SHAPE_SIDES.get(name, 4)
    size, radius = 110, 44
    cx = cy = size / 2
    parts = int(_num(p.get("parts", 0)) or 0)
    shaded = int(_num(p.get("shaded", 0)) or 0)
    outline = _SHAPE if parts > 1 else _SHADED

    if sides == 0:
        inner = f'<circle cx="{cx}" cy="{cy}" r="{radius}" {outline}/>'
    else:
        points = " ".join(f"{x:.1f},{y:.1f}" for x, y in _corners(name, cx, cy, radius))
        inner = f'<polygon points="{points}" {outline}/>'

    # Divided into equal wedges from the middle, so the division works for any shape.
    if parts > 1:
        wedges = []
        for index in range(parts):
            start = math.radians(-90 + index * 360 / parts)
            end = math.radians(-90 + (index + 1) * 360 / parts)
            x1, y1 = cx + radius * math.cos(start), cy + radius * math.sin(start)
            x2, y2 = cx + radius * math.cos(end), cy + radius * math.sin(end)
            if index < shaded:
                large = 1 if (end - start) > math.pi else 0
                wedges.append(
                    f'<path d="M{cx:.1f},{cy:.1f} L{x1:.1f},{y1:.1f} '
                    f'A{radius},{radius} 0 {large} 1 {x2:.1f},{y2:.1f} Z" {_SHADED}/>'
                )
            wedges.append(
                f'<line x1="{cx:.1f}" y1="{cy:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" {_MARK}/>'
            )
        inner = "".join(wedges) + inner
    return _svg(size, size, inner)


def _symmetry(p: dict[str, Any]) -> str:
    """A shape with its lines of symmetry — drawn, or left for the learner to find.

    ``show`` false is the point of the question most of the time: the shape is printed plain and
    the child draws the mirror line on it, so the figure has to leave the room to do that.
    """
    name = str(p.get("name", "square")).strip().lower()
    size, radius = 110, 44
    cx = cy = size / 2
    sides = _SHAPE_SIDES.get(name, 4)
    show = p.get("show")
    wanted = int(_num(p.get("lines", sides if sides else 1)) or 0)

    if sides == 0:
        body = f'<circle cx="{cx}" cy="{cy}" r="{radius}" {_SOLID}/>'
    else:
        points = " ".join(f"{x:.1f},{y:.1f}" for x, y in _corners(name, cx, cy, radius))
        body = f'<polygon points="{points}" {_SOLID}/>'

    mirrors = ""
    if show:
        reach = radius + 6
        for index in range(max(0, wanted)):
            angle = math.radians(-90 + index * 180 / max(1, wanted))
            dx, dy = reach * math.cos(angle), reach * math.sin(angle)
            mirrors += (
                f'<line x1="{cx - dx:.1f}" y1="{cy - dy:.1f}" x2="{cx + dx:.1f}" '
                f'y2="{cy + dy:.1f}" stroke="{_ACCENT}" stroke-width="1.2" '
                f'stroke-dasharray="4 3"/>'
            )
    return _svg(size, size, body + mirrors)


def _angle(p: dict[str, Any]) -> str:
    """Two rays from a point, with an arc to measure or name.

    The number is printed only when the question is not asking for it — a sheet that labels the
    angle it wants measured has given the answer away.
    """
    degrees = _num(p.get("degrees", 45))
    size = 110
    ox, oy = 18.0, 92.0
    reach = 74.0
    turn = math.radians(degrees)
    ax, ay = ox + reach, oy
    bx, by = ox + reach * math.cos(turn), oy - reach * math.sin(turn)

    arc_r = 22.0
    sx, sy = ox + arc_r, oy
    ex, ey = ox + arc_r * math.cos(turn), oy - arc_r * math.sin(turn)
    large = 1 if degrees > 180 else 0
    arc = f'<path d="M{sx:.1f},{sy:.1f} A{arc_r},{arc_r} 0 {large} 0 {ex:.1f},{ey:.1f}" {_MARK}/>'
    # A right angle is shown with the square it is named for, not an arc.
    if abs(degrees - 90) < 0.5:
        arc = (
            f'<path d="M{ox + 14:.1f},{oy:.1f} L{ox + 14:.1f},{oy - 14:.1f} '
            f'L{ox:.1f},{oy - 14:.1f}" {_MARK}/>'
        )

    label = ""
    if p.get("show_degrees"):
        mid = math.radians(degrees / 2)
        label = _label(ox + 36 * math.cos(mid), oy - 36 * math.sin(mid) + 4, f"{_fmt(degrees)}°")

    rays = (
        f'<line x1="{ox:.1f}" y1="{oy:.1f}" x2="{ax:.1f}" y2="{ay:.1f}" {_SHAPE}/>'
        f'<line x1="{ox:.1f}" y1="{oy:.1f}" x2="{bx:.1f}" y2="{by:.1f}" {_SHAPE}/>'
    )
    return _svg(size, size, rays + arc + label)


_DRAWERS = {
    "rectangle": _rectangle,
    "triangle": _triangle,
    "line": _line,
    "quadratic": _quadratic,
    "bars": _bars,
    "ten_frame": _ten_frame,
    "counters": _counters,
    "array": _array,
    "number_line": _number_line,
    "fraction_bar": _fraction_bar,
    "fraction_circle": _fraction_circle,
    "clock": _clock,
    "shape": _shape,
    "symmetry": _symmetry,
    "angle": _angle,
}

#: Where a figure sits relative to its question (#243).
#:
#: ``beside`` — a small drawing next to a short question, the common case at primary.
#: ``above`` — the picture sets the scene and the question reads under it, for a word problem or
#: anything whose stem runs on; also what a narrow column falls back to, because text and a picture
#: cannot sit side by side in a third of a page.
#: ``across`` — the figure *is* the thing being read: a chart, a graph, a number line. The question
#: is a prompt under it and the drawing gets the whole width.
Place = Literal["beside", "above", "across"]

#: Figures that are read rather than glanced at. These take the width.
_READ: frozenset[str] = frozenset({"bars", "line", "quadratic", "number_line"})

#: Past this many characters a stem is a word problem, not a prompt, and the picture goes above it.
_LONG_STEM = 90


def place_for(figure: Any, question: Any = None, *, columns: int | None = None) -> Place:
    """Where this figure should sit beside this question.

    A rule of the figure's kind and the question's shape, not a per-sheet setting: a bar chart is
    read whatever the template says, and a question with four options has no room beside it on any
    sheet. The block's own column count (#242) is the one template input, because a picture cannot
    sit beside text in a third of a page however much we would like it to.
    """
    spec = _as_figure(figure) if figure is not None else None
    if spec is None:
        return "beside"
    if spec.kind in _READ:
        return "across"
    if columns and columns >= 2:
        return "above"
    stem = str(_get(question, "stem") or "")
    options = _get(question, "options")
    if options or len(stem) > _LONG_STEM:
        return "above"
    return "beside"


def _get(item: Any, field: str) -> Any:
    """Read a field whether the question arrives as a model or as plain JSON."""
    if isinstance(item, dict):
        return item.get(field)
    return getattr(item, field, None)


__all__ = ["Figure", "FigureKind", "Place", "place_for", "render_drawing", "render_figure"]


def render_drawing(svg: Any) -> Markup:
    """One sanitised SVG on its own, for an option that *is* a picture (#402).

    The same whitelist as a question figure — a drawing arriving from the model is never
    trusted — but with no `<figure>` wrapper or caption, because this sits inside a list item
    beside its letter.
    """
    clean = sanitise(svg if isinstance(svg, str) else None)
    if clean is None:
        return Markup("")
    return Markup(clean.markup)
