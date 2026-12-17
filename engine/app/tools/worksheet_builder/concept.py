"""What the sheet is *for*, decided before a single question is written (#385).

A worksheet used to be planned as a quota: the requested minutes became a question count, the
count was shared across the key stage's fixed sections, and the model was asked to fill them.
Twelve correct questions on a topic is not a worksheet a teacher recognises — it has no idea in
it, so nothing ties one question to the next.

So generation now starts here. One small call asks for three *activity concepts* for the topic:
what the pupil actually does, how long it takes, what it needs drawn. The service picks one and
the content call writes that single activity. The two that were not chosen are kept in
provenance, because they cost nothing to store and a later issue can offer them as "try a
different idea" without the builder growing a step.

Picking is deliberately ours, not the model's: a concept is only usable if we can draw what it
asks for and it fits the time and the page, and those are facts we hold and it does not.
"""

from __future__ import annotations

from app.core.llm import CallOptions, LlmService, Message, StructuredResult
from app.core.schemas.figure import FigureKind
from app.tools.worksheet_builder import prompts
from app.tools.worksheet_builder.context import WorksheetContext
from app.tools.worksheet_builder.plan import item_budget
from app.tools.worksheet_builder.schemas import ActivityConcept, ConceptSet, WorksheetInput

CONCEPT_VERSION = f"{prompts.CONCEPT_NAME}@{prompts.CONCEPT_VERSION}"

#: The kinds the renderer can actually draw. A concept that needs anything else is not usable,
#: however good the idea is — the sheet would describe a picture it never prints (#232).
DRAWABLE: frozenset[str] = frozenset(FigureKind.__args__)  # type: ignore[attr-defined]

#: A concept asking for fewer than this is a warm-up, not a worksheet.
_MIN_ITEMS = 3


async def propose(
    llm: LlmService, request: WorksheetInput, context: WorksheetContext
) -> StructuredResult[ConceptSet]:
    """Ask for three activity concepts for this topic, year group and length."""
    return await llm.generate_structured(
        ConceptSet,
        [
            Message("system", prompts.CONCEPT_SYSTEM),
            Message("user", prompts.concept_prompt(request, context)),
        ],
        tool="worksheet-builder",
        options=CallOptions(
            # Higher than the content call: the three ideas should differ from each other.
            temperature=0.8,
            tags={"prompt": CONCEPT_VERSION, "topic": context.cache_tag},
        ),
    )


def usable(concept: ActivityConcept, request: WorksheetInput) -> bool:
    """Can we print this one? Enough items, few enough for the pages, and all of it drawable."""
    if concept.item_count < _MIN_ITEMS or concept.item_count > item_budget(request):
        return False
    return all(kind in DRAWABLE for kind in concept.figure_kinds)


def choose(concepts: list[ActivityConcept], request: WorksheetInput) -> ActivityConcept | None:
    """The usable concept closest to the time the teacher asked for.

    Ties keep the order the model returned them in, so the same three concepts always pick the
    same one and a cached sheet matches the sheet that was generated.
    """
    candidates = [c for c in concepts if usable(c, request)]
    if not candidates:
        return None
    return min(
        candidates,
        key=lambda c: (abs(c.minutes - request.length_minutes), concepts.index(c)),
    )


__all__ = ["CONCEPT_VERSION", "DRAWABLE", "choose", "propose", "usable"]
