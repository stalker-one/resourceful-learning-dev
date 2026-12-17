"""``lesson-studio`` logic: prompt the model, then keep only what the teacher's words support."""

from __future__ import annotations

import re

from app.core.llm import CallOptions, LlmService, Message
from app.tools.lesson_studio import prompts
from app.tools.lesson_studio.schemas import ClassSuggestion, OrganiseClassInput, OrganisedClass

KEY = "lesson-studio"

_ATTAINMENT = {"working-towards", "mixed", "expected", "greater-depth"}
_CODE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,11}$")

#: The bounds the response schema cannot carry (Gemini refuses them), applied after the call.
_MAX_TEXT = 300
_MAX_QUOTE = 400
_MAX_CODES = 40
_MAX_SUGGESTIONS = 60


#: Curly quotes as typed on phones and pasted from Word, straightened before comparing.
_QUOTES = str.maketrans({0x2018: "'", 0x2019: "'", 0x201C: '"', 0x201D: '"'})


def _squash(text: str) -> str:
    """Lower-case, curly quotes straightened, runs of whitespace and punctuation as one space."""
    return re.sub(r"[\s.,;:!?]+", " ", text.translate(_QUOTES).lower()).strip()


def grounded(result: OrganisedClass, payload: OrganiseClassInput) -> OrganisedClass:
    """Drops anything the notes do not say: the model organises, it never invents (slide 31b)."""
    notes = _squash(payload.notes)
    options = {option.casefold(): option for option in payload.need_options}
    kept: list[ClassSuggestion] = []
    seen: set[tuple[str, str]] = set()
    for item in result.suggestions:
        quote = _squash(item.quote)
        if len(quote) < 2 or quote not in notes:
            continue
        value = item.value.strip()
        if item.field == "attainment" and value not in _ATTAINMENT:
            continue
        if item.field == "need":
            if value.casefold() not in options:
                continue
            value = options[value.casefold()]
        if item.field == "pupil" and (not _CODE.match(value) or _squash(value) not in notes):
            continue
        codes = [code for code in item.pupil_codes if _CODE.match(code) and _squash(code) in notes]
        key = (item.field, value.casefold())
        if not value or key in seen:
            continue
        seen.add(key)
        kept.append(
            item.model_copy(
                update={
                    "value": value[:_MAX_TEXT],
                    "detail": item.detail.strip()[:_MAX_TEXT],
                    "quote": item.quote.strip()[:_MAX_QUOTE],
                    "pupil_codes": list(dict.fromkeys(codes))[:_MAX_CODES],
                }
            )
        )
        if len(kept) >= _MAX_SUGGESTIONS:
            break
    return OrganisedClass(suggestions=kept)


async def organise_class(llm: LlmService, payload: OrganiseClassInput) -> OrganisedClass:
    messages = [
        Message("system", prompts.ORGANISE_SYSTEM),
        Message(
            "user",
            prompts.organise_prompt(
                notes=payload.notes,
                subject=payload.subject,
                year_group=payload.year_group,
                need_options=payload.need_options,
            ),
        ),
    ]
    result = await llm.generate_structured(
        OrganisedClass,
        messages,
        tool=KEY,
        options=CallOptions(
            temperature=0.1,
            tags={"prompt": f"{prompts.ORGANISE_NAME}@{prompts.ORGANISE_VERSION}"},
        ),
    )
    return grounded(result.value, payload)
