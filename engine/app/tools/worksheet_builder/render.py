"""Rendering a stored ``WorksheetDocument`` (the JSON in ``worksheet_documents``) to the printed
worksheet and its answer sheet: HTML from ``templates/worksheet.html`` on the shared brand base,
PDF through the shared WeasyPrint layer with the on-disk cache.

The theme comes from the request the document was generated for (``style``) unless overridden;
``printer_friendly`` is greyscale with thin rules, ``colourful`` uses the brand gradient and
tinted boxes. The layout — type size, density, answer space — comes from the document's own key
stage through the tokens in ``app.core.render.key_stage`` (#192), not from the theme. The cache
key covers the template version, theme, variant and the document itself, so a template change
re-renders, and a document carries its key stage, so two key stages never share a cached file.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from app.core.render import (
    PageMeta,
    PdfCache,
    arrange,
    content_key,
    environment,
    pack,
    page_count,
    shows,
    span_for,
)
from app.core.render.blocks import BLOCKS, _field
from app.core.render.pictures import mascot_of, scatter
from app.core.render.template import WorksheetTemplate
from app.core.render.templates import THEMES

TEMPLATE_VERSION = "worksheet@1"
TEMPLATES = Path(__file__).parent / "templates"

_env = environment(TEMPLATES)


def theme_for(
    document: dict[str, Any], request: dict[str, Any] | None, override: str | None
) -> str:
    """The theme to print with: explicit override, else the request's ``style``, else plain."""
    for candidate in (override, (request or {}).get("style")):
        if candidate in THEMES:
            return str(candidate)
    return "printer_friendly"


def render_html(
    document: dict[str, Any],
    *,
    answers: bool = False,
    theme: str = "printer_friendly",
    hints: bool = False,
    template: WorksheetTemplate | None = None,
) -> str:
    meta = document.get("meta") or {}
    page = PageMeta(
        title=f"{document.get('title', 'Worksheet')}{' — Answers' if answers else ''}",
        subtitle=str(document.get("subtitle") or ""),
        theme=theme if theme in THEMES else "printer_friendly",
        document_id=str(document.get("id") or ""),
        kind="answers" if answers else "worksheet",
        key_stage=str(meta.get("keyStage") or "KS3"),
        year_group=str(meta.get("yearGroup") or ""),
        template=template,
    )
    jinja = _env.get_template("worksheet.html")
    # Which blocks appear, in what order and how wide — the school's template has the say (#224).
    blocks = arrange(
        document.get("sections") or [],
        template.blocks if template else None,
        is_primary=page.tokens.is_primary,
    )
    # The furniture: the key stage's own answer, unless a template arranged the sheet, in which
    # case placing a block turns it on and leaving it out turns it off (#263, #264). The template
    # is what a school decided; the key stage is only what nobody decided.
    choices = template.blocks if template else None
    tokens = page.tokens
    shown = {
        kind: shows(choices, kind, default=default)
        for kind, default in (
            ("worked-example", True),
            ("challenge", True),
            ("well-done", tokens.show_well_done),
            ("self-assessment", tokens.show_self_check),
            ("tip", tokens.show_next_steps),
        )
    }
    # The order the foot panels were placed in, so row 4 prints before row 5 (#264). Without an
    # arrangement there is nothing to order by, and the sheet keeps the order it always had.
    placed_order = [str(_field(choice, "kind")) for choice in (choices or ())]
    at_the_foot = ("well-done", "self-assessment", "tip")
    ordered = [kind for kind in placed_order if kind in at_the_foot and shown[kind]]
    ordered += [kind for kind in at_the_foot if shown[kind] and kind not in ordered]
    # A panel takes the width the school gave it, the same as a question block does. Until #290
    # these were furniture with a fixed width, so a Tip / Hint Box set to "the whole row" stayed
    # half a row while the Word Problem above it widened — the setting was there and did nothing.
    spans = {
        str(_field(choice, "kind")): _field(choice, "span")
        for choice in (choices or ())
        if _field(choice, "span")
    }
    foot = pack([{"kind": kind, "span": spans.get(kind, "half")} for kind in ordered])

    # The questions grid is wider than the arranged blocks: the worked example leads it, in the
    # same container and the same grid. Packing only the arranged middle left the lead stranded
    # in a half-row of its own, so the whole grid is packed together, in render order (#290).
    lead: list[dict[str, Any]] = []
    if document.get("workedExample") and shown["worked-example"]:
        lead.append(
            {
                "kind": "worked-example",
                # A school that set a width for it gets that width; until #290 this block computed
                # its own and ignored the template, the same way the foot panels did.
                "span": spans.get("worked-example")
                or span_for("worked-example", is_primary=tokens.is_primary),
            }
        )
    grid = [*lead, *blocks]
    for entry, packed in zip(grid, pack(grid), strict=True):
        entry["span"] = packed["span"]
    worked_example_span = lead[0]["span"] if lead else "half"
    # The key stage's closing challenge is a grid of one in a container of its own, so half of it
    # would always be white space. It takes the row it is already on.
    challenge_span = "full"
    # A school's own heading for a piece of furniture, the way a question block already takes one.
    titles = {
        str(_field(choice, "kind")): _field(choice, "title")
        for choice in (choices or ())
        if _field(choice, "title")
    }
    # The teacher's own pictures, spread across the blocks that will take one (#245). Seeded on
    # the document so a reprint is the same sheet, not a new arrangement of the same pictures.
    images = template.images if template else []
    pictures = scatter(images, blocks, seed=str(document.get("id") or document.get("title") or ""))
    # The title block keeps a slot for a mascot at the key stages that have one. A teacher's own
    # mascot goes in it rather than floating over the year group, key stage and subject (#262);
    # where the key skills list takes that corner instead there is no slot and it stays in the
    # page corner, with the header giving up the width.
    mascot = mascot_of(images)
    tokens = page.tokens
    # Where the school put it (#291). All four are places in the flow — the top two in the header
    # row, the bottom two in the foot — so a mascot can be moved without ever landing on a
    # question, which is what positioning it absolutely used to do (#262).
    mascot_position = (template.show.mascot_position if template else None) or "top-right"
    at_the_top = mascot_position.startswith("top")
    in_slot = (
        bool(mascot)
        and tokens.show_mascot
        and at_the_top
        and not (tokens.show_key_skills and document.get("objectives"))
    )
    return jinja.render(
        doc=document,
        page=page,
        answers=answers,
        hints=hints,
        blocks=blocks,
        shown=shown,
        titles=titles,
        foot=foot,
        worked_example_span=worked_example_span,
        challenge_span=challenge_span,
        arranged=bool(choices),
        block_name=lambda kind: BLOCKS[kind].label,
        pictures=pictures,
        mascot=mascot,
        mascot_in_slot=in_slot,
        mascot_position=mascot_position,
    )


def render_html_and_count(
    document: dict[str, Any],
    *,
    answers: bool = False,
    theme: str = "printer_friendly",
    hints: bool = False,
    template: WorksheetTemplate | None = None,
    base_url: str | None = None,
) -> tuple[str, int | None]:
    """The page as HTML, with the number of pages it prints as — ``None`` if this host cannot say.

    One layout for both: a preview wants to show the page *and* tell the truth about how many
    sheets it is, and the second of those is only knowable by paginating it (#298).
    """
    html = render_html(document, answers=answers, theme=theme, hints=hints, template=template)
    return html, page_count(html, base_url=base_url)


def pdf_key(
    document: dict[str, Any],
    *,
    answers: bool,
    theme: str,
    hints: bool,
    template: WorksheetTemplate | None = None,
) -> str:
    payload = json.dumps(document, sort_keys=True, separators=(",", ":"))
    # A school's template changes the page, so two schools never share a cached file (#200).
    stamp = template.fingerprint() if template else "default"
    variant = (
        f"{'answers' if answers else 'worksheet'}:{theme}:{'hints' if hints else 'nohints'}:{stamp}"
    )
    return content_key(TEMPLATE_VERSION, variant, payload)


def render_pdf(
    cache: PdfCache,
    document: dict[str, Any],
    *,
    answers: bool = False,
    theme: str = "printer_friendly",
    hints: bool = False,
    template: WorksheetTemplate | None = None,
    base_url: str | None = None,
) -> tuple[Path, bool]:
    """The PDF file for ``document`` (rendered or from the cache) and whether it was cached."""
    key = pdf_key(document, answers=answers, theme=theme, hints=hints, template=template)
    cached = cache.get(key)
    if cached is not None:
        return cached, True
    html = render_html(document, answers=answers, theme=theme, hints=hints, template=template)
    return cache.render(key, html, base_url=base_url)[0], False


def filename(document: dict[str, Any], *, answers: bool) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", str(document.get("title", "worksheet")).lower()).strip("-")
    return f"{slug or 'worksheet'}{'-answers' if answers else ''}.pdf"


__all__ = [
    "TEMPLATE_VERSION",
    "filename",
    "pdf_key",
    "render_html",
    "render_html_and_count",
    "render_pdf",
    "theme_for",
]
