"""What a drawing actually shows, read back from its own geometry (#1128).

The worksheet model writes its figures as raw SVG, so a drawing and the answer beside it are two
independent claims. Nothing checked that they agreed, and a Year 2 time sheet shipped where they
did not: *"Which clock shows half past 7?"* over four option clocks that **all** read 3:30, with
the key saying "Clock A".

This module reads a figure the way a child does — off the picture — so the answer can be checked
against it. It is deliberately forgiving about markup and strict about geometry: the model may
draw a clock any way it likes, but the hands either point at the stated time or they do not.

Only clocks for now. They are the case that went wrong, the reading is unambiguous, and the rest
of the figure kinds want their own evidence before being guessed at.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from xml.etree.ElementTree import Element

from defusedxml.ElementTree import fromstring

SVG_NS = "http://www.w3.org/2000/svg"

#: How far from the face's centre a line may start and still count as a hand, as a fraction of
#: the radius. Hands are drawn from the middle; tick marks live out at the rim.
_CENTRE_SLACK = 0.25

#: The shortest a hand may be, as a fraction of the radius. Below this it is a hub dot or a tick.
_MIN_HAND = 0.25


@dataclass(frozen=True, slots=True)
class ClockFace:
    """The time a drawn face shows."""

    hour: int
    minute: int

    def __str__(self) -> str:
        return f"{self.hour}:{self.minute:02d}"


def _local(tag: str) -> str:
    return tag.split("}", 1)[1] if tag.startswith("{") else tag


def _f(node: Element, name: str) -> float | None:
    try:
        return float(str(node.get(name)).strip())
    except (TypeError, ValueError):
        return None


def _segments(root: Element) -> list[tuple[float, float, float, float]]:
    """Every straight segment in the drawing, from `<line>` and simple `<path>` data."""
    out: list[tuple[float, float, float, float]] = []
    for node in root.iter():
        tag = _local(node.tag)
        if tag == "line":
            x1, y1, x2, y2 = (_f(node, k) for k in ("x1", "y1", "x2", "y2"))
            if None not in (x1, y1, x2, y2):
                out.append((x1, y1, x2, y2))  # type: ignore[arg-type]
        elif tag == "path":
            d = node.get("d") or ""
            # Only the plain "move then line" shape a hand is drawn with; anything curvier is
            # not a hand and is better ignored than guessed at.
            m = re.fullmatch(
                r"\s*M\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*L\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*Z?\s*",
                d,
                re.IGNORECASE,
            )
            if m:
                out.append(tuple(float(g) for g in m.groups()))  # type: ignore[arg-type]
    return out


def _face(root: Element) -> tuple[float, float, float] | None:
    """The biggest circle in the drawing: the clock face, as (cx, cy, r)."""
    best: tuple[float, float, float] | None = None
    for node in root.iter():
        if _local(node.tag) != "circle":
            continue
        cx, cy, r = _f(node, "cx"), _f(node, "cy"), _f(node, "r")
        if None in (cx, cy, r) or not r or r <= 0:
            continue
        if best is None or r > best[2]:
            best = (cx, cy, r)  # type: ignore[assignment]
    return best


def _bearing(cx: float, cy: float, x: float, y: float) -> float:
    """Degrees clockwise from twelve, in SVG coordinates where y grows downward."""
    return (math.degrees(math.atan2(x - cx, -(y - cy))) + 360) % 360


def clock_from_svg(markup: str | None) -> ClockFace | None:
    """The time this drawing shows, or `None` when it is not a readable clock.

    `None` is not a complaint — most figures are not clocks, and a face drawn in some way this
    cannot follow must not be reported as wrong. Only a face whose hands are legible produces a
    reading, and only a reading can disagree with an answer.
    """
    if not markup or "<" not in markup:
        return None
    try:
        root = fromstring(markup)
    except Exception:
        return None

    face = _face(root)
    if face is None:
        return None
    cx, cy, radius = face

    hands: list[tuple[float, float, float]] = []  # (length, bearing, length again for sorting)
    for x1, y1, x2, y2 in _segments(root):
        # A hand runs outward from the middle; either end may be written first.
        for (sx, sy), (ex, ey) in (((x1, y1), (x2, y2)), ((x2, y2), (x1, y1))):
            if math.hypot(sx - cx, sy - cy) > radius * _CENTRE_SLACK:
                continue
            length = math.hypot(ex - sx, ey - sy)
            if length < radius * _MIN_HAND or length > radius * 1.2:
                continue
            hands.append((length, _bearing(cx, cy, ex, ey), length))
            break

    if len(hands) < 2:
        return None

    hands.sort(key=lambda h: -h[0])
    minute_bearing = hands[0][1]
    hour_bearing = hands[1][1]

    minute = round(minute_bearing / 6) % 60
    """
    The hour, read with the minute taken off it.

    A correctly drawn face puts the hour hand part of the way to the next number — at half past
    seven it sits between the 7 and the 8 — so rounding its bearing would give 8 as often as 7.
    Subtracting the half-degree per minute puts it back on its own hour before rounding.
    """
    hour = round((hour_bearing - minute * 0.5) / 30) % 12
    return ClockFace(hour=hour or 12, minute=minute)


#: "half past 7", "7:30", "quarter to 4", "3 o'clock" — how an answer writes a time.
_OCLOCK = re.compile(r"\b(\d{1,2})\s*o'?\s*clock\b", re.IGNORECASE)
_HALF_PAST = re.compile(r"\bhalf\s*past\s*(\d{1,2})\b", re.IGNORECASE)
_QUARTER_PAST = re.compile(r"\bquarter\s*past\s*(\d{1,2})\b", re.IGNORECASE)
_QUARTER_TO = re.compile(r"\bquarter\s*to\s*(\d{1,2})\b", re.IGNORECASE)
_MINUTES_PAST = re.compile(r"\b(\d{1,2})\s*minutes?\s*past\s*(\d{1,2})\b", re.IGNORECASE)
_MINUTES_TO = re.compile(r"\b(\d{1,2})\s*minutes?\s*to\s*(\d{1,2})\b", re.IGNORECASE)
_DIGITAL = re.compile(r"\b(\d{1,2})[:.](\d{2})\b")


def clock_from_text(text: str | None) -> ClockFace | None:
    """The time an answer states, or `None` when it does not state one.

    Written in the order a sentence resolves: the most specific wording first, so "quarter past
    7" is not read as the bare "7" that `o'clock` would find.
    """
    if not text:
        return None
    s = " ".join(str(text).split())

    if m := _MINUTES_TO.search(s):
        mins, hour = int(m.group(1)), int(m.group(2))
        return ClockFace(hour=(hour - 1) or 12, minute=(60 - mins) % 60)
    if m := _MINUTES_PAST.search(s):
        return ClockFace(hour=int(m.group(2)) % 12 or 12, minute=int(m.group(1)) % 60)
    if m := _QUARTER_TO.search(s):
        hour = int(m.group(1))
        return ClockFace(hour=(hour - 1) or 12, minute=45)
    if m := _QUARTER_PAST.search(s):
        return ClockFace(hour=int(m.group(1)) % 12 or 12, minute=15)
    if m := _HALF_PAST.search(s):
        return ClockFace(hour=int(m.group(1)) % 12 or 12, minute=30)
    if m := _DIGITAL.search(s):
        return ClockFace(hour=int(m.group(1)) % 12 or 12, minute=int(m.group(2)) % 60)
    if m := _OCLOCK.search(s):
        return ClockFace(hour=int(m.group(1)) % 12 or 12, minute=0)
    return None


def clocks_agree(drawn: ClockFace, stated: ClockFace, *, minute_slack: int = 3) -> bool:
    """Whether a drawn face and a stated time are the same time.

    A few minutes of slack on the minute hand, because the model places it by hand and a degree
    or two either side of the six is still half past to anybody reading it. The hour must match
    exactly: that is the part a learner is being asked about.
    """
    if drawn.hour != stated.hour:
        return False
    gap = abs(drawn.minute - stated.minute)
    return min(gap, 60 - gap) <= minute_slack


__all__ = ["ClockFace", "clock_from_svg", "clock_from_text", "clocks_agree"]
