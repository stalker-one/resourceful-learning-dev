"""Sample worksheets, one per key stage — a real sheet of that age.

They are package data rather than test fixtures because the product uses them: the template
builder (#200) previews a school's template against the sample for the key stage being edited,
and the render tests check the five templates (#193-#197) against the same documents.
"""

from __future__ import annotations

import copy
import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.core.render.blocks import BLOCKS
from app.core.render.key_stage import SECTION_IDS, normalise_key_stage
from app.core.render.template import WorksheetTemplate

SAMPLES = Path(__file__).parent

#: EYFS has no sample of its own; a KS1 sheet is the closest thing to preview against.
_FALLBACK = {"EYFS": "KS1"}


def sample_key_stages() -> list[str]:
    return sorted(path.stem.upper() for path in SAMPLES.glob("ks*.json"))


@lru_cache(maxsize=8)
def _load(name: str) -> str:
    return (SAMPLES / f"{name}.json").read_text(encoding="utf-8")


def sample_document(key_stage: str) -> dict[str, Any]:
    """The sample worksheet for a key stage, as a fresh dictionary the caller may edit."""
    code = normalise_key_stage(key_stage)
    code = _FALLBACK.get(code, code)
    if code.lower() not in {path.stem for path in SAMPLES.glob("ks*.json")}:
        code = "KS3"
    document: dict[str, Any] = json.loads(_load(code.lower()))
    return document


def sample_for(key_stage: str, template: WorksheetTemplate | None) -> dict[str, Any]:
    """The sample worksheet, laid out as this template arranges it (#263).

    A real sheet is generated from the template, so its sections are the blocks the teacher
    placed. The sample is written in advance and cannot be, which is why the preview used to
    show a full key-stage sheet whatever was placed — four panels nobody asked for, and a block
    that was placed missing because no sample section happened to classify as it.

    So the sample is dealt out across the placed blocks instead: one panel each, in order, under
    the teacher's own headings, reusing the sample's questions when there are more blocks than
    sections. The questions are the key stage's rather than the block's kind — this is a preview
    of the layout, and the sample has no multiple choice of its own to show — but the panels, the
    order, the widths, the colours and the pictures are exactly what will print.
    """
    document = sample_document(key_stage)
    placed = template.question_blocks() if template else []
    pool: list[dict[str, Any]] = document.get("sections") or []
    if not placed or not pool:
        return document

    sections: list[dict[str, Any]] = []
    for index, block in enumerate(placed[: len(SECTION_IDS)]):
        section = copy.deepcopy(pool[index % len(pool)])
        section["id"] = SECTION_IDS[index]
        section["title"] = block.title or BLOCKS[block.kind].label
        section["block"] = block.kind
        section["blockId"] = block.id
        # Fresh question ids: the same sample section may be dealt to two blocks, and two
        # questions with one id would collide in the numbering and the anchors.
        for number, question in enumerate(section.get("questions") or [], start=1):
            question["id"] = f"{section['id']}{number}"
        sections.append(section)
    document["sections"] = sections
    return document


__all__ = ["SAMPLES", "sample_document", "sample_for", "sample_key_stages"]
