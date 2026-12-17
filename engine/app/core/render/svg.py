"""Make a model-written SVG safe to put on a worksheet (#398).

Fifteen hand-written maths primitives cannot serve 1622 curriculum topics, so the model draws
the figure itself and we print the drawing. That means markup from a language model reaches a
PDF, and the only honest way to allow that is to rebuild the document from a whitelist rather
than to scan it for things we dislike: anything not explicitly permitted does not survive.

What is refused outright, before parsing: a doctype or entity declaration (an SVG needs
neither, and both are how XML parsers are made to consume a machine). What is dropped during
the rebuild: every element and attribute not on the lists below — `script`, `foreignObject`,
`style`, `image`, `use`, `href` in any namespace, `on*` handlers, and any value reaching outside
the document.

The sanitiser also reports what the drawing contains. `labels` is every piece of text in it,
which is how the validator checks that a figure does not print the answer beside the question
asking for it, and `elements` is how it checks a drawing is not empty.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from xml.etree.ElementTree import Element, tostring

from defusedxml.ElementTree import fromstring

SVG_NS = "http://www.w3.org/2000/svg"

#: Shapes, grouping, text and the few structural elements a diagram needs. No `image` (loads a
#: file), no `use` (dereferences), no `foreignObject` (arbitrary HTML), no `style` (a stylesheet
#: reaches the rest of the sheet), no `script`.
ALLOWED_TAGS: frozenset[str] = frozenset(
    {
        "svg",
        "g",
        "title",
        "desc",
        "defs",
        "marker",
        "path",
        "rect",
        "circle",
        "ellipse",
        "line",
        "polyline",
        "polygon",
        "text",
        "tspan",
    }
)

#: Geometry, presentation and the handful of layout attributes. Deliberately no `style`: one
#: inline declaration can carry a url() out of the document, and everything worth setting has
#: its own presentation attribute.
ALLOWED_ATTRS: frozenset[str] = frozenset(
    {
        "viewBox",
        "preserveAspectRatio",
        "class",
        "id",
        "transform",
        "d",
        "points",
        "x",
        "y",
        "x1",
        "y1",
        "x2",
        "y2",
        "cx",
        "cy",
        "r",
        "rx",
        "ry",
        "width",
        "height",
        "dx",
        "dy",
        "fill",
        "fill-opacity",
        "fill-rule",
        "stroke",
        "stroke-width",
        "stroke-linecap",
        "stroke-linejoin",
        "stroke-dasharray",
        "stroke-opacity",
        "opacity",
        "font-size",
        "font-family",
        "font-weight",
        "font-style",
        "text-anchor",
        "dominant-baseline",
        "letter-spacing",
        "marker-start",
        "marker-mid",
        "marker-end",
        "markerWidth",
        "markerHeight",
        "refX",
        "refY",
        "orient",
        "markerUnits",
    }
)

#: The only attributes allowed to hold a `url(...)`, and only pointing inside this document.
_REFERENCING = frozenset({"marker-start", "marker-mid", "marker-end", "fill", "stroke"})
_LOCAL_REF = re.compile(r"^url\(#[A-Za-z_][\w.:-]*\)$")

#: Refused before the parser sees them. An SVG figure needs no doctype and no entities, and both
#: are the usual way to turn a parser into a denial of service.
_FORBIDDEN_PROLOGUE = re.compile(r"<!\s*(DOCTYPE|ENTITY)", re.IGNORECASE)

#: A drawing larger than this is not a worksheet figure; it is a payload.
MAX_CHARS = 20_000
MAX_ELEMENTS = 600
MAX_DEPTH = 24


@dataclass(frozen=True, slots=True)
class CleanSvg:
    """A sanitised drawing, and what it is made of."""

    markup: str
    #: Every piece of text printed in the drawing, in document order.
    labels: tuple[str, ...] = ()
    #: How many drawable elements survived — an SVG with none is an empty box.
    elements: int = 0
    #: Labels whose anchor falls outside the viewBox, so the sheet prints them clipped or not at
    #: all (#1120).
    #:
    #: The model writes the SVG itself, and a perimeter question with six side labels is where it
    #: runs out of room: a worksheet shipped with "8 cm" sliced in half at the right edge, which
    #: makes a fully-specified question look unanswerable.
    clipped_labels: tuple[str, ...] = ()

    @property
    def is_empty(self) -> bool:
        return self.elements == 0


@dataclass(slots=True)
class _Walk:
    elements: int = 0
    labels: list[str] = field(default_factory=list)
    #: (text, x, y) for every label, so placement can be checked against the viewBox.
    placed: list[tuple[str, float, float]] = field(default_factory=list)


def _local(tag: str) -> str:
    """`{http://www.w3.org/2000/svg}rect` -> `rect`; a tag in any other namespace is dropped."""
    if not tag.startswith("{"):
        return tag
    namespace, _, name = tag[1:].partition("}")
    return name if namespace == SVG_NS else ""


def _attr_name(name: str) -> str:
    """Namespaced attributes are dropped entirely: that is where `xlink:href` lives."""
    return "" if name.startswith("{") else name


def _keep_attr(name: str, value: str) -> bool:
    if name not in ALLOWED_ATTRS:
        return False
    lowered = value.strip().lower()
    if "javascript:" in lowered or "data:" in lowered or "<" in lowered:
        return False
    if "url(" in lowered:
        # A reference may only point inside this drawing, and only from an attribute that is
        # meant to carry one.
        return name in _REFERENCING and bool(_LOCAL_REF.match(value.strip()))
    return True


def _clean(source: Element, walk: _Walk, depth: int = 0) -> Element | None:
    tag = _local(source.tag)
    if tag not in ALLOWED_TAGS or depth > MAX_DEPTH or walk.elements >= MAX_ELEMENTS:
        return None

    node = Element(tag)
    for name, value in source.attrib.items():
        plain = _attr_name(name)
        if plain and _keep_attr(plain, value):
            node.set(plain, value)

    if source.text and source.text.strip():
        node.text = source.text
        if tag in ("text", "tspan"):
            text = source.text.strip()
            walk.labels.append(text)
            x, y = _coord(node.get("x")), _coord(node.get("y"))
            if x is not None and y is not None:
                walk.placed.append((text, x, y))
    if tag not in ("svg", "g", "defs", "title", "desc"):
        walk.elements += 1

    for child in source:
        kept = _clean(child, walk, depth + 1)
        if kept is not None:
            node.append(kept)
            if child.tail and child.tail.strip():
                kept.tail = child.tail
    return node


def sanitise(svg: str | None) -> CleanSvg | None:
    """Rebuild `svg` from the whitelist, or return None if it cannot be made safe.

    None means the figure is dropped: a question is better with no picture than with one we
    could not read, and a drawing that fails here is never repaired into the sheet.
    """
    if not svg or not svg.strip():
        return None
    text = svg.strip()
    if len(text) > MAX_CHARS or _FORBIDDEN_PROLOGUE.search(text):
        return None
    try:
        root = fromstring(text)
    except Exception:
        return None
    if _local(root.tag) != "svg":
        return None

    walk = _Walk()
    cleaned = _clean(root, walk)
    if cleaned is None or walk.elements == 0:
        return None

    # The sheet decides how big a figure is, not the model: keep the coordinate system and drop
    # the absolute size so the key stage's own figure width applies (#192).
    if not cleaned.get("viewBox"):
        width, height = cleaned.get("width"), cleaned.get("height")
        if not (width and height):
            return None
        cleaned.set("viewBox", f"0 0 {_number(width)} {_number(height)}")
    cleaned.attrib.pop("width", None)
    cleaned.attrib.pop("height", None)
    cleaned.set("class", "fig-svg")
    cleaned.set("role", "img")

    markup = tostring(cleaned, encoding="unicode")
    # ElementTree writes the default namespace back in as `ns0:`; the browser and WeasyPrint
    # both want a plain `xmlns`.
    markup = markup.replace("<svg ", f'<svg xmlns="{SVG_NS}" ', 1)
    return CleanSvg(
        markup=markup,
        labels=tuple(walk.labels),
        elements=walk.elements,
        clipped_labels=_outside(cleaned.get("viewBox", ""), walk.placed),
    )


def _coord(raw: str | None) -> float | None:
    """One SVG coordinate as a number, or None when it is a unit or an expression we cannot read."""
    if raw is None:
        return None
    try:
        return float(raw.strip())
    except ValueError:
        return None


def _outside(viewbox: str, placed: list[tuple[str, float, float]]) -> tuple[str, ...]:
    """Which labels sit outside the drawing's own coordinate box.

    A label anchored past the edge is clipped by the sheet, so the number it carries is lost and
    the question stops being answerable from the picture. Only the anchor is checked, because the
    text's width depends on a font the engine does not measure — a label that starts inside and
    runs over is a near miss this cannot see, and a prompt rule covers that instead.
    """
    parts = viewbox.replace(",", " ").split()
    if len(parts) != 4:
        return ()
    try:
        min_x, min_y, width, height = (float(p) for p in parts)
    except ValueError:
        return ()
    if width <= 0 or height <= 0:
        return ()
    return tuple(
        text
        for text, x, y in placed
        if not (min_x <= x <= min_x + width and min_y <= y <= min_y + height)
    )


def _number(raw: str) -> str:
    match = re.match(r"\s*(\d+(?:\.\d+)?)", raw)
    return match.group(1) if match else "0"


__all__ = [
    "ALLOWED_ATTRS",
    "ALLOWED_TAGS",
    "MAX_CHARS",
    "MAX_ELEMENTS",
    "CleanSvg",
    "sanitise",
]
