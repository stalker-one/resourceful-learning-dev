"""Which English Hub section a content document is for (#989): the "Let AI decide" choice.

Read from the file name, the title and the headings only — a document's organisation says what
it is long before its body does, and that keeps this one small, fast call. If the model cannot
answer, keyword matching on the same words gives a suggestion anyway; the admin confirms or
changes it before anything is imported, so a wrong guess costs one click.
"""

from __future__ import annotations

import base64
import binascii
import re
from typing import Literal

from pydantic import BaseModel, Field, model_validator
from pydantic_core import PydanticCustomError

from app.core.llm import CallOptions, LlmService, Message
from app.core.schemas.question import CamelModel
from app.hub.extract import UnsupportedDocument
from app.tools.english_hub.document import Block, outline, read_blocks
from app.tools.english_hub.schemas import SourceDocument

KEY = "english-hub"

TargetKey = Literal[
    "overview",
    "full-text",
    "act-by-act",
    "characters",
    "themes",
    "context",
    "quotations",
    "essay-plans",
    "final-quiz",
]

#: What each section holds, for the model and as the reason shown to the admin.
DESCRIPTIONS: dict[str, str] = {
    "overview": "the text's overview page: at a glance, key facts, plot summary, characters and "
    "themes in brief, FAQs",
    "full-text": "the full original text to read, scene by scene or chapter by chapter, "
    "optionally with notes and recaps per scene",
    "act-by-act": "the story act by act (or chapter by chapter): each act's summary, its scenes "
    "and quotes to remember",
    "characters": "character studies, one per character",
    "themes": "theme studies, one per theme, with trackers, evidence and exam focus",
    "context": "historical, social and literary context topics",
    "quotations": "a bank of key quotations with meanings and analysis",
    "essay-plans": "essay questions with plans, model paragraphs or essays",
    "final-quiz": "a final quiz or challenge: many multiple-choice questions on the whole text",
}

#: Words that give a document away, strongest first within each section.
KEYWORDS: dict[str, tuple[str, ...]] = {
    "full-text": ("full reader", "full text", "original text", "read the full", "reader content"),
    "act-by-act": (
        "act by act",
        "story unfolds",
        "all five acts",
        "chapter by chapter",
        "act at a glance",
    ),
    "characters": ("character", "characters hub", "character study"),
    "themes": ("themes hub", "all themes", "theme tracker", "theme"),
    "context": ("context", "historical", "jacobean", "victorian"),
    "quotations": ("key quotations", "quotation", "quote bank", "quotes"),
    "essay-plans": ("essay studio", "essay plan", "essay question", "essay"),
    "final-quiz": ("final challenge", "final quiz", "question records", "challenge"),
    "overview": ("overview", "at a glance", "plot summary", "introduction"),
}


class DetectInput(CamelModel):
    article_title: str = Field(min_length=1, max_length=200)
    text: str | None = None
    document: SourceDocument | None = None

    @model_validator(mode="after")
    def _one_source(self) -> DetectInput:
        if bool(self.text and self.text.strip()) == bool(self.document):
            raise PydanticCustomError("invalid_input", "send exactly one of `text` or `document`")
        return self


class Detection(CamelModel):
    section_key: TargetKey
    #: 0 to 1: how sure the suggestion is. Below about 0.5 the admin should look twice.
    confidence: float
    reason: str
    #: Where the suggestion came from: the model, or keywords when the model could not answer.
    source: Literal["model", "keywords"]


class _ModelAnswer(BaseModel):
    section_key: TargetKey
    confidence: float = Field(ge=0, le=1)
    reason: str


def _blocks(request: DetectInput) -> tuple[list[Block], str]:
    if request.text and request.text.strip():
        return read_blocks(request.text.encode("utf-8"), "pasted.txt"), "pasted text"
    assert request.document is not None
    try:
        blob = base64.b64decode(request.document.content_base64, validate=True)
        return read_blocks(blob, request.document.filename), request.document.filename
    except (binascii.Error, ValueError, UnsupportedDocument):
        return [], request.document.filename


def by_keywords(name: str, blocks: list[Block]) -> Detection:
    """The best keyword match on the file name, the title and the headings."""
    headings = [b.text for b in blocks if b.level][:40]
    head = " ".join([name.replace("_", " ").replace("-", " "), *headings])
    lowered = head.lower()
    scores: dict[str, float] = {}
    for key, words in KEYWORDS.items():
        for rank, word in enumerate(words):
            hits = len(re.findall(re.escape(word), lowered))
            if hits:
                scores[key] = scores.get(key, 0.0) + hits * (len(words) - rank)
    if not scores:
        return Detection(
            section_key="overview",
            confidence=0.2,
            reason="Nothing in the title or headings named a section; please choose one.",
            source="keywords",
        )
    best = max(scores, key=lambda k: scores[k])
    share = scores[best] / sum(scores.values())
    return Detection(
        section_key=best,
        confidence=round(min(0.9, 0.3 + 0.6 * share), 2),
        reason=f"The title and headings look like {DESCRIPTIONS[best]}.",
        source="keywords",
    )


async def detect(llm: LlmService | None, request: DetectInput) -> Detection:
    blocks, name = _blocks(request)
    fallback = by_keywords(name, blocks)
    if llm is None or not blocks:
        return fallback
    first_lines = "\n".join(b.text[:200] for b in blocks[:12])
    sections = "\n".join(f"- {key}: {text}" for key, text in DESCRIPTIONS.items())
    prompt = (
        f"A content document for the English Hub page of {request.article_title}.\n"
        f"File name: {name}\n\nFirst lines:\n{first_lines}\n\n"
        f"Headings:\n{outline(blocks, 3000)}\n\n"
        f"Which ONE section is it for?\n{sections}\n\n"
        "Answer with `section_key`, `confidence` (0 to 1) and a one-sentence `reason` an admin "
        "would understand."
    )
    try:
        result = await llm.generate_structured(
            _ModelAnswer,
            [Message("user", prompt)],
            tool=KEY,
            options=CallOptions(
                temperature=0, thinking_budget=0, tags={"prompt": "english-hub.detect@1"}
            ),
        )
    except Exception:  # a suggestion is optional; keywords still give one
        return fallback
    answer = result.value
    return Detection(
        section_key=answer.section_key,
        confidence=round(answer.confidence, 2),
        reason=answer.reason.strip() or fallback.reason,
        source="model",
    )


__all__ = ["DESCRIPTIONS", "DetectInput", "Detection", "by_keywords", "detect"]
