"""Reference tool for the generation pipeline (#46): short-answer questions on one topic.

Never mounted (the registry skips ``_``-prefixed packages); used by the pipeline tests and as
the worked example of a :class:`~app.core.pipeline.ToolDefinition`. Real tools are created with
``python -m app.scaffold tool <key>`` which produces the same shape.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.core.llm import CallOptions, LlmService, Message, StructuredResult
from app.core.pipeline import Finding, Item
from app.core.validators import (
    critic,
    curriculum_alignment,
    marks_total,
    maths_answers,
    near_duplicates,
    reading_age,
    safety,
)
from app.hub.models import RhSubject, RhTopic, RhUnit

KEY = "example"
PROMPT_VERSION = "example.generate@1"


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ExampleRequest(_Model):
    key_stage: str
    year_group: str
    subject_id: int
    unit_id: int | None = None
    topic_id: int
    count: int = Field(default=3, ge=1, le=20)
    marks_per_question: int = 1


class ExampleQuestion(_Model):
    prompt: str
    answer: str
    # Present for maths questions: the expression the answer is computed from (verified by sympy).
    expression: str | None = None
    marks: int = 1


class ExampleDraft(_Model):
    title: str
    questions: list[ExampleQuestion] = Field(min_length=1)


@dataclass(frozen=True, slots=True)
class ExampleContext:
    topic_name: str
    unit_name: str
    subject_name: str
    objectives: tuple[str, ...]


SYSTEM = "You write short-answer questions for UK learners. Answer only with JSON."


class ExampleTool:
    key = KEY
    version = "0.1.0"
    prompt_version = PROMPT_VERSION
    input_model = ExampleRequest
    output_model = ExampleDraft

    def __init__(self, *, use_critic: bool = False) -> None:
        self.use_critic = use_critic

    async def build_context(self, session: AsyncSession, request: ExampleRequest) -> ExampleContext:
        topic = await session.get(RhTopic, request.topic_id)
        if topic is None:
            raise NotFoundError(f"Topic {request.topic_id} is not in the curriculum mirror")
        unit = await session.get(RhUnit, topic.unit_id)
        subject = await session.get(RhSubject, unit.subject_id) if unit else None
        return ExampleContext(
            topic_name=topic.name,
            unit_name=unit.name if unit else "",
            subject_name=subject.name if subject else "",
            objectives=tuple(topic.objectives),
        )

    async def generate(
        self, llm: LlmService, request: ExampleRequest, context: ExampleContext
    ) -> StructuredResult[ExampleDraft]:
        return await llm.generate_structured(
            ExampleDraft,
            [Message("system", SYSTEM), Message("user", self._prompt(request, context))],
            tool=self.key,
            options=CallOptions(temperature=0.4, tags={"prompt": self.prompt_version}),
        )

    async def validate(
        self,
        draft: ExampleDraft,
        request: ExampleRequest,
        context: ExampleContext,
        llm: LlmService | None,
    ) -> list[Finding]:
        items = self.items(draft)
        findings: list[Finding] = []
        if len(items) != request.count:
            findings.append(
                Finding(
                    severity="blocking",
                    code="COUNT",
                    message=f"expected {request.count} questions, got {len(items)}",
                )
            )
        findings += maths_answers(items)
        findings += near_duplicates(items)
        findings += marks_total(items, request.count * request.marks_per_question)
        findings += safety(items)
        findings += reading_age(items, request.key_stage)
        if self.use_critic and llm is not None:
            findings += await critic(
                llm,
                items,
                tool=self.key,
                topic=context.topic_name,
                key_stage=request.key_stage,
                year_group=request.year_group,
            )
        return findings

    async def repair(
        self,
        llm: LlmService,
        draft: ExampleDraft,
        findings: Sequence[Finding],
        request: ExampleRequest,
        context: ExampleContext,
    ) -> StructuredResult[ExampleDraft]:
        problems = "\n".join(
            f"- {f.item_ref or 'all'}: {f.message}" + (f" ({f.suggestion})" if f.suggestion else "")
            for f in findings
        )
        return await llm.generate_structured(
            ExampleDraft,
            [
                Message("system", SYSTEM),
                Message("user", self._prompt(request, context)),
                Message("assistant", draft.model_dump_json(by_alias=True)),
                Message(
                    "user",
                    "Fix only the flagged questions, keep the rest unchanged, and return the "
                    f"full corrected JSON:\n{problems}",
                ),
            ],
            tool=self.key,
            options=CallOptions(
                temperature=0.2, tags={"prompt": self.prompt_version, "stage": "repair"}
            ),
        )

    async def alignment(self, session: AsyncSession, request: ExampleRequest) -> list[Finding]:
        """Curriculum alignment needs the session; tools call it from their route before ``run``."""
        return await curriculum_alignment(
            session,
            topic_id=request.topic_id,
            unit_id=request.unit_id,
            subject_id=request.subject_id,
            key_stage=request.key_stage,
            year_group=request.year_group,
        )

    @staticmethod
    def items(draft: ExampleDraft) -> list[Item]:
        return [
            Item(
                ref=f"q{index}",
                stem=q.prompt,
                answer=q.answer,
                marks=q.marks,
                extra={"expression": q.expression} if q.expression else {},
            )
            for index, q in enumerate(draft.questions, start=1)
        ]

    @staticmethod
    def _prompt(request: ExampleRequest, context: ExampleContext) -> str:
        objectives = "\n".join(f"- {o}" for o in context.objectives) or "- (none listed)"
        return (
            f"{request.key_stage} {request.year_group} {context.subject_name}: "
            f"{context.unit_name} / {context.topic_name}\nObjectives:\n{objectives}\n\n"
            f"Write {request.count} short-answer questions worth {request.marks_per_question} "
            "mark(s) each. For maths questions include the expression the answer comes from."
        )


TOOL_DEFINITION = ExampleTool()

__all__ = ["TOOL_DEFINITION", "ExampleDraft", "ExampleQuestion", "ExampleRequest", "ExampleTool"]
