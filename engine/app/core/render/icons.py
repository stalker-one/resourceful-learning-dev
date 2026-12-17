"""The small pieces of artwork a worksheet needs, drawn as inline SVG.

A star for a challenge, a trophy for finishing, three faces for "how did you find this?" — the
furniture of a primary sheet. They are inline rather than image files because a worksheet is
printed as often as it is read: no request, no missing asset, no grey box where the reward was.

Presentation attributes only (WeasyPrint ignores stylesheet fill/stroke on inline SVG), and every
icon carries a title so a screen reader says something useful.
"""

from __future__ import annotations

import html
from typing import Literal

from markupsafe import Markup

IconName = Literal["star", "trophy", "face-happy", "face-neutral", "face-sad", "tick", "lightbulb"]

_INK = "#0b1220"
_GOLD = "#f2b418"
_GREEN = "#16a34a"
_AMBER = "#d97706"
_RED = "#dc2626"
_BLUE = "#2f6bb3"


def _svg(body: str, title: str, size: int) -> Markup:
    return Markup(
        f'<svg class="icon" xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
        f'viewBox="0 0 24 24" role="img" aria-label="{html.escape(title)}">'
        f"<title>{html.escape(title)}</title>{body}</svg>"
    )


def _face(colour: str, mouth: str, title: str, size: int) -> Markup:
    return _svg(
        f'<circle cx="12" cy="12" r="9.5" fill="none" stroke="{colour}" stroke-width="1.6"/>'
        f'<circle cx="8.8" cy="10" r="1.2" fill="{colour}"/>'
        f'<circle cx="15.2" cy="10" r="1.2" fill="{colour}"/>'
        f'<path d="{mouth}" fill="none" stroke="{colour}" stroke-width="1.6" '
        f'stroke-linecap="round"/>',
        title,
        size,
    )


def icon(name: IconName | str, size: int = 24) -> Markup:
    """One icon by name; an unknown name draws nothing rather than a broken box."""
    match name:
        case "star":
            return _svg(
                '<path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5'
                'L2.6 9.4l6.5-.9z" '
                f'fill="{_GOLD}" stroke="{_INK}" stroke-width="0.8" stroke-linejoin="round"/>',
                "Challenge",
                size,
            )
        case "trophy":
            return _svg(
                f'<path d="M7 4h10v4a5 5 0 0 1-10 0z" fill="{_GOLD}" stroke="{_INK}" '
                'stroke-width="0.8"/>'
                f'<path d="M7 5H4.5v1.5A3.5 3.5 0 0 0 8 10M17 5h2.5v1.5A3.5 3.5 0 0 1 16 10" '
                f'fill="none" stroke="{_INK}" stroke-width="1.2"/>'
                f'<path d="M12 13v4M9 20h6M9.5 20a2.5 2.5 0 0 1 5 0" fill="none" stroke="{_INK}" '
                'stroke-width="1.4" stroke-linecap="round"/>',
                "Well done",
                size,
            )
        case "face-happy":
            return _face(_GREEN, "M8 14.6a4.8 4.8 0 0 0 8 0", "Easy", size)
        case "face-neutral":
            return _face(_AMBER, "M8.4 14.8h7.2", "Just right", size)
        case "face-sad":
            return _face(_RED, "M8 15.8a4.8 4.8 0 0 1 8 0", "Tricky", size)
        case "tick":
            return _svg(
                f'<path d="M4.5 12.8l4.6 4.6L19.5 7" fill="none" stroke="{_GREEN}" '
                'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
                "Correct",
                size,
            )
        case "lightbulb":
            return _svg(
                '<path d="M12 3a6 6 0 0 0-3.4 10.9c.6.4.9 1 .9 1.7v.4h5v-.4c0-.7.3-1.3.9-1.7'
                'A6 6 0 0 0 12 3z" '
                f'fill="{_GOLD}" fill-opacity="0.35" stroke="{_BLUE}" stroke-width="1.4"/>'
                f'<path d="M10 19h4M10.5 21h3" fill="none" stroke="{_BLUE}" stroke-width="1.4" '
                'stroke-linecap="round"/>',
                "Did you know",
                size,
            )
        case _:
            return Markup("")


def self_check(labels: tuple[str, str, str] = ("Easy", "Just right", "Tricky")) -> Markup:
    """The three-face "how did you find this?" row every template ends with."""
    faces = zip(("face-happy", "face-neutral", "face-sad"), labels, strict=True)
    cells = "".join(
        f'<div class="self-check-option">{icon(name, 30)}'
        f'<span class="self-check-label">{html.escape(label)}</span></div>'
        for name, label in faces
    )
    return Markup(f'<div class="self-check">{cells}</div>')


def stars(count: int = 3, size: int = 26) -> Markup:
    """A row of stars for a KS1 reward panel."""
    return Markup("".join(str(icon("star", size)) for _ in range(max(0, min(count, 5)))))


__all__ = ["IconName", "icon", "self_check", "stars"]
