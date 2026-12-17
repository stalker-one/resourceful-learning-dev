"""Printed output shared by tools: maths typesetting (``maths``), SVG figures (``figures``),
reward and self-check artwork (``icons``),
the blocks a sheet is made of (``blocks``), what a worksheet looks like at each key stage
(``key_stage``), the Jinja environment with the brand base template (``templates``) and
HTML → PDF with a file cache (``pdf``)."""

from app.core.render.blocks import (
    BLOCK_ORDER,
    BLOCKS,
    BlockKind,
    BlockSpec,
    arrange,
    catalogue,
    classify,
    pack,
    shows,
    span_for,
)
from app.core.render.figures import Figure, render_figure
from app.core.render.icons import icon, self_check, stars
from app.core.render.key_stage import (
    KEY_STAGES,
    KeyStageTokens,
    all_tokens,
    key_stage_for_year,
    normalise_key_stage,
    tokens_for,
)
from app.core.render.maths import plain_to_latex, render_maths
from app.core.render.pdf import (
    PdfCache,
    RenderUnavailableError,
    content_key,
    html_to_pdf,
    page_count,
    pdf_available,
)
from app.core.render.template import DEFAULT_TEMPLATE, WorksheetTemplate, parse_template
from app.core.render.templates import BRAND, THEMES, PageMeta, environment

__all__ = [
    "BLOCKS",
    "BLOCK_ORDER",
    "BRAND",
    "DEFAULT_TEMPLATE",
    "KEY_STAGES",
    "THEMES",
    "BlockKind",
    "BlockSpec",
    "Figure",
    "KeyStageTokens",
    "PageMeta",
    "PdfCache",
    "RenderUnavailableError",
    "WorksheetTemplate",
    "all_tokens",
    "arrange",
    "catalogue",
    "classify",
    "content_key",
    "environment",
    "html_to_pdf",
    "icon",
    "key_stage_for_year",
    "normalise_key_stage",
    "pack",
    "page_count",
    "parse_template",
    "pdf_available",
    "plain_to_latex",
    "render_figure",
    "render_maths",
    "self_check",
    "shows",
    "span_for",
    "stars",
    "tokens_for",
]
