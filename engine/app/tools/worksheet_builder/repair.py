"""Repair for ``worksheet-builder``: the model rewrites only the flagged questions; every
unflagged question is restored verbatim from the previous draft afterwards, so a repair round
can never quietly change a question that had already passed."""

from __future__ import annotations

from collections.abc import Sequence

from app.core.llm import CallOptions, LlmService, Message, StructuredResult
from app.core.pipeline import Finding
from app.tools.worksheet_builder import prompts
from app.tools.worksheet_builder.context import WorksheetContext
from app.tools.worksheet_builder.generator import PROMPT_VERSION, messages
from app.tools.worksheet_builder.schemas import ActivityConcept, WorksheetDraft, WorksheetInput


def describe(findings: Sequence[Finding]) -> str:
    lines = []
    for f in findings:
        target = f"question {f.item_ref}" if f.item_ref else "whole worksheet"
        hint = f" — {f.suggestion}" if f.suggestion else ""
        lines.append(f"- {target}: {f.message}{hint}")
    return "\n".join(lines)


def merge(previous: WorksheetDraft, repaired: WorksheetDraft, flagged: set[str]) -> WorksheetDraft:
    """Keeps unflagged questions exactly as they were; takes flagged ones from the repair."""
    if not flagged:
        return repaired
    kept = {q.id: q for q in previous.questions if q.id not in flagged}
    sections = []
    for section in repaired.sections:
        questions = [kept.get(q.id, q) if q.id in kept else q for q in section.questions]
        sections.append(section.model_copy(update={"questions": questions}))
    return repaired.model_copy(update={"sections": sections})


async def repair(
    llm: LlmService,
    draft: WorksheetDraft,
    findings: Sequence[Finding],
    request: WorksheetInput,
    context: WorksheetContext,
    concept: ActivityConcept | None = None,
) -> StructuredResult[WorksheetDraft]:
    """Rewrite the flagged questions.

    The concept has to come back in (#385): the repair conversation replays the original
    messages, and replaying them without the activity asks for the key stage's headings
    instead. The model obliges, and a sheet that was one activity comes back as five generic
    sections with the brief still at the top of it.
    """
    flagged = {f.item_ref for f in findings if f.item_ref}
    whole_document = any(f.item_ref is None for f in findings)
    result = await llm.generate_structured(
        WorksheetDraft,
        [
            *messages(request, context, concept),
            Message("assistant", draft.model_dump_json(by_alias=True)),
            Message("user", prompts.repair_prompt(describe(findings))),
        ],
        tool="worksheet-builder",
        options=CallOptions(temperature=0.3, tags={"prompt": PROMPT_VERSION, "stage": "repair"}),
    )
    if whole_document:
        # A structural problem (counts, worked example, marks) may need any question to move.
        return result
    merged = merge(draft, result.value, flagged)
    return StructuredResult(
        value=merged,
        raw_text=result.raw_text,
        model=result.model,
        usage=result.usage,
        latency_ms=result.latency_ms,
        repairs=result.repairs,
    )


__all__ = ["describe", "merge", "repair"]
