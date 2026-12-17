"""Jinja environment for printed documents: the shared base template and print stylesheet in
``app/core/render/templates``, plus a tool's own template folder in front of them. Autoescaping
is on; maths and figures come back as ``Markup`` from the filters."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from random import Random
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.core.render.blocks import classify, span_for
from app.core.render.figures import place_for, render_drawing, render_figure
from app.core.render.icons import icon, self_check, stars
from app.core.render.key_stage import KeyStageTokens, tokens_for
from app.core.render.maths import render_maths
from app.core.render.template import WorksheetTemplate
from app.core.schemas.text import said

CORE_TEMPLATES = Path(__file__).parent / "templates"

BRAND = {
    "name": "Resourceful Learning",
    "site": "resourcefullearning.co.uk",
    "tagline": "Curriculum aligned · Automatically checked · Ready to print",
    "primary": "#2f6bb3",
    "primary_strong": "#255a9c",
    "violet": "#6d5efc",
    "secondary": "#f8d654",
    "mint": "#7bcfa4",
    "ink": "#0b1220",
    "ink_muted": "#475569",
    "border": "#d7e3f4",
    "wash": "#f3e8ff",
    "blue_50": "#eff6ff",
}

Theme = str  # "printer_friendly" | "colourful"
THEMES: tuple[str, ...] = ("printer_friendly", "colourful")


@dataclass(frozen=True, slots=True)
class PageMeta:
    """What the base template prints in the header and footer of every page."""

    title: str
    subtitle: str = ""
    theme: str = "printer_friendly"
    document_id: str = ""
    kind: str = "worksheet"
    #: Curriculum position, which decides the type size, density and answer space (#192).
    key_stage: str = "KS3"
    year_group: str = ""
    #: The school's own template, when it has one; its overrides sit on top of the tokens (#200).
    template: WorksheetTemplate | None = None

    @property
    def tokens(self) -> KeyStageTokens:
        base = tokens_for(self.key_stage, self.year_group)
        return self.template.apply(base) if self.template else base

    @property
    def brand_name(self) -> str:
        return (self.template.brand.name if self.template else None) or str(BRAND["name"])

    @property
    def brand_tagline(self) -> str:
        return (self.template.brand.tagline if self.template else None) or str(BRAND["tagline"])

    @property
    def logo_url(self) -> str:
        return (self.template.brand.logo_url if self.template else None) or ""

    @property
    def template_css(self) -> str:
        return self.template.css() if self.template else ""

    @property
    def numbering(self) -> str:
        """``per-panel`` at primary and ``continuous`` above it, unless the template says."""
        chosen = self.template.numbering if self.template else None
        return chosen or ("per-panel" if self.tokens.is_primary else "continuous")


def shuffled(items: Sequence[Any], seed: str = "") -> list[Any]:
    """`items` in a fixed scrambled order (#398).

    A matching question stores `right[i]` as the partner of `left[i]`, which is the only shape
    worth validating — but printing them in that order hands the pupil the answers. The order is
    seeded by the question id so the same sheet prints the same way every time: a worksheet a
    teacher printed last term and prints again must not come out re-ordered.
    """
    out = list(items)
    # Not a security choice: this scrambles a matching column so the
    # same sheet reprints identically. A seeded shuffle is the point.
    Random(seed or "rl").shuffle(out)  # noqa: S311
    return out


def cells(row: str) -> list[str]:
    """One table row's cells. `_` is a blank for the pupil to fill in (#398)."""
    return [cell.strip() for cell in str(row).split("|")]


def environment(*tool_dirs: Path) -> Environment:
    env = Environment(
        loader=FileSystemLoader([str(d) for d in (*tool_dirs, CORE_TEMPLATES)]),
        autoescape=select_autoescape(enabled_extensions=("html", "xml"), default=False),
        trim_blocks=True,
        lstrip_blocks=True,
    )
    env.filters["maths"] = render_maths
    env.filters["figure"] = render_figure
    env.filters["drawing"] = render_drawing
    env.filters["shuffled"] = shuffled
    env.filters["cells"] = cells
    env.filters["said"] = said
    # Where a figure sits is a rule of its kind and its question, not a template setting (#243).
    env.globals["figure_place"] = place_for
    env.globals["brand"] = BRAND
    # The furniture of a printed sheet: a star, a trophy, the three faces (#201).
    env.globals["icon"] = icon
    env.globals["self_check"] = self_check
    env.globals["stars"] = stars
    # Which of the twelve blocks a set of questions makes, and whether it takes the whole
    # row or half of one (#222).
    env.globals["block_kind"] = classify
    env.globals["block_span"] = span_for
    return env


__all__ = ["BRAND", "CORE_TEMPLATES", "THEMES", "PageMeta", "Theme", "environment"]
