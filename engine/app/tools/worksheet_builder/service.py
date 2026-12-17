"""``worksheet-builder`` on the shared pipeline, plus turning a validated draft into the stored
``WorksheetDocument`` (id, meta, provenance) and saving it to ``worksheet_documents``."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import UserContext
from app.core.llm import LlmService, StructuredResult
from app.core.pipeline import Finding, PipelineResult, cache_key
from app.core.validators import curriculum_alignment
from app.tools.worksheet_builder import concept as concept_step
from app.tools.worksheet_builder import repair as repair_step
from app.tools.worksheet_builder.context import WorksheetContext, build_context
from app.tools.worksheet_builder.generator import PROMPT_VERSION, generate
from app.tools.worksheet_builder.models import WorksheetRow
from app.tools.worksheet_builder.plan import Plan, make_plan
from app.tools.worksheet_builder.schemas import (
    ActivityConcept,
    Meta,
    Provenance,
    Section,
    Validation,
    WorksheetDocument,
    WorksheetDraft,
    WorksheetInput,
)
from app.tools.worksheet_builder.validator import CHECKS, validate

KEY = "worksheet-builder"
VERSION = "0.1.0"


class WorksheetTool:
    key = KEY
    version = VERSION
    prompt_version = PROMPT_VERSION
    input_model = WorksheetInput
    output_model = WorksheetDraft

    def __init__(self, *, user: UserContext | None = None, use_critic: bool = True) -> None:
        self.user = user
        self.use_critic = use_critic
        #: Filled by `generate` and read by `finalize` for provenance (#385). A fresh tool is
        #: built per request, and a cache hit skips `generate` entirely, so these stay empty on
        #: a cached sheet — which is what `provenance.cached` already says.
        self.concepts: list[ActivityConcept] = []
        self.concept: ActivityConcept | None = None

    async def build_context(
        self, session: AsyncSession, request: WorksheetInput
    ) -> WorksheetContext:
        return await build_context(session, request, self.user)

    async def plan_activity(
        self, llm: LlmService, request: WorksheetInput, context: WorksheetContext
    ) -> ActivityConcept | None:
        """Decide what the sheet is before writing it (#385).

        A failure here is not a failed worksheet: the sheet falls back to the key stage's own
        headings, which is how every sheet was built before this. So the concept pass is allowed
        to come back with nothing, and the one thing it must not do is take the job down.

        Only the call itself is guarded. Reading the result is deliberately outside the `try`,
        because a mistake there is a mistake in this file rather than a bad day from the model,
        and swallowing it would quietly turn every sheet back into the old quota of sections
        with nothing in the logs to say so.
        """
        try:
            proposals = await concept_step.propose(llm, request, context)
        except Exception:
            return None
        self.concepts = list(proposals.value.concepts)
        self.concept = concept_step.choose(self.concepts, request)
        return self.concept

    async def generate(
        self, llm: LlmService, request: WorksheetInput, context: WorksheetContext
    ) -> StructuredResult[WorksheetDraft]:
        # A teacher who arranged their own blocks (#263) said what the sheet is by laying it
        # out, so there is nothing for the concept pass to decide and no call worth paying for.
        placed = request.template.question_blocks() if request.template else []
        concept = None if placed else await self.plan_activity(llm, request, context)
        return await generate(llm, request, context, concept)

    async def validate(
        self,
        draft: WorksheetDraft,
        request: WorksheetInput,
        context: WorksheetContext,
        llm: LlmService | None,
    ) -> list[Finding]:
        return await validate(
            draft, request, context, llm, use_critic=self.use_critic, concept=self.concept
        )

    async def repair(
        self,
        llm: LlmService,
        draft: WorksheetDraft,
        findings: Sequence[Finding],
        request: WorksheetInput,
        context: WorksheetContext,
    ) -> StructuredResult[WorksheetDraft]:
        return await repair_step.repair(llm, draft, findings, request, context, self.concept)

    async def alignment(self, session: AsyncSession, request: WorksheetInput) -> list[Finding]:
        ref = request.curriculum
        return await curriculum_alignment(
            session,
            topic_id=ref.topic_id,
            unit_id=ref.unit_id,
            subject_id=ref.subject_id,
            key_stage=ref.key_stage,
            year_group=ref.year_group,
        )


#: What a GCSE header calls the difficulty the sheet was asked for (#196).
_TIER = {"foundation": "Foundation tier", "higher": "Higher tier", "mixed": "Mixed difficulty"}


def _stamp_blocks(sections: Sequence[Section], plan: Plan) -> list[Section]:
    """Record which block each section was written for (#263).

    The plan knows, the model does not need to, and the renderer should not have to work it back
    out of the questions. Matched on the section id the prompt asked for, falling back to the
    order they came in; a sheet planned without a template is left alone.
    """
    by_id = {entry.id: entry for entry in plan.sections if entry.kind}
    if not by_id:
        return list(sections)
    stamped: list[Section] = []
    for position, section in enumerate(sections):
        entry = by_id.get(section.id)
        if entry is None and position < len(plan.sections):
            entry = plan.sections[position] if plan.sections[position].kind else None
        stamped.append(
            section.model_copy(update={"block": entry.kind, "block_id": entry.block_id})
            if entry
            else section
        )
    return stamped


def finalize(
    result: PipelineResult[WorksheetDraft],
    request: WorksheetInput,
    context: WorksheetContext,
    *,
    model: str,
    document_id: uuid.UUID | None = None,
    concepts: Sequence[ActivityConcept] = (),
    concept: ActivityConcept | None = None,
) -> WorksheetDocument:
    draft = result.output
    questions = draft.questions
    sections = _stamp_blocks(draft.sections, make_plan(request, concept))
    return WorksheetDocument(
        id=str(document_id or uuid.uuid4()),
        title=draft.title,
        subtitle=draft.subtitle
        or f"{context.subject_name} · {context.year_group}"
        + (f" · {request.curriculum.exam_board}" if request.curriculum.exam_board else ""),
        objectives=draft.objectives or list(context.objectives),
        activity=draft.activity,
        worked_example=draft.worked_example,
        sections=sections,
        footer=draft.footer,
        meta=Meta(
            topic=context.topic_name,
            skill=request.curriculum.skill,
            time_minutes=request.length_minutes,
            total_marks=sum(q.marks for q in questions),
            question_count=len(questions),
            key_stage=context.key_stage,
            year_group=context.year_group,
            subject=context.subject_name,
            exam_board=request.curriculum.exam_board or "",
            tier=_TIER.get(request.difficulty, ""),
        ),
        provenance=Provenance(
            prompt_version=result.prompt_version or PROMPT_VERSION,
            model=model,
            cache_key=cache_key(KEY, PROMPT_VERSION, model, request),
            cached=result.cached,
            validation=Validation(
                rounds=result.repairs,
                checks=CHECKS,
                advisory=[f.model_dump() for f in result.findings],
            ),
            concepts=list(concepts),
            chosen_concept=concept.title if concept else "",
            concept_prompt_version=concept_step.CONCEPT_VERSION if concepts else "",
        ),
    )


async def save(
    session: AsyncSession,
    document: WorksheetDocument,
    request: WorksheetInput,
    user: UserContext | None,
) -> WorksheetRow:
    row = WorksheetRow(
        id=uuid.UUID(document.id),
        user_id=user.user_id if user else None,
        school_id=user.school_id if user else None,
        topic_id=request.curriculum.topic_id,
        # Recorded so a whole-unit sheet can be found at all, and so a topic sheet still says
        # which unit it came from (#1109).
        unit_id=request.curriculum.unit_id,
        tool_version=VERSION,
        request=request.model_dump(mode="json", by_alias=True),
        document=document.model_dump(mode="json", by_alias=True),
        created_at=datetime.now(UTC),
    )
    session.add(row)
    return row


async def load(session: AsyncSession, document_id: uuid.UUID) -> WorksheetRow | None:
    return await session.get(WorksheetRow, document_id)


def to_document(row: WorksheetRow) -> dict[str, Any]:
    return dict(row.document)


__all__ = ["KEY", "VERSION", "WorksheetTool", "finalize", "load", "save", "to_document"]
