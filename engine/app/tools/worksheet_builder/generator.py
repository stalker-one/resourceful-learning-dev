"""The structured generation for ``worksheet-builder``: one call produces the whole draft."""

from __future__ import annotations

from app.core.llm import CallOptions, LlmService, Message, StructuredResult
from app.tools.worksheet_builder import prompts
from app.tools.worksheet_builder.context import WorksheetContext
from app.tools.worksheet_builder.plan import make_plan
from app.tools.worksheet_builder.schemas import ActivityConcept, WorksheetDraft, WorksheetInput

PROMPT_VERSION = f"{prompts.NAME}@{prompts.VERSION}"


def messages(
    request: WorksheetInput,
    context: WorksheetContext,
    concept: ActivityConcept | None = None,
) -> list[Message]:
    return [
        Message("system", prompts.SYSTEM),
        Message(
            "user",
            prompts.user_prompt(request, context, make_plan(request, concept), concept),
        ),
    ]


async def generate(
    llm: LlmService,
    request: WorksheetInput,
    context: WorksheetContext,
    concept: ActivityConcept | None = None,
) -> StructuredResult[WorksheetDraft]:
    return await llm.generate_structured(
        WorksheetDraft,
        messages(request, context, concept),
        tool="worksheet-builder",
        options=CallOptions(
            temperature=0.5,
            tags={"prompt": PROMPT_VERSION, "topic": context.cache_tag},
        ),
    )


__all__ = ["PROMPT_VERSION", "generate", "messages"]
