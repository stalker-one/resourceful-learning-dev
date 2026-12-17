"""The lesson planner (#1237): goals, shape, a full lesson with a QA pass, section rewrites.

The model writes into fixed structures (slide 40); this module keeps what it returns honest:
lengths clipped to what a screen and a Word export can hold, timings that add up to the lesson,
and the QA pass (slide 43) applied before the teacher sees anything.
"""

from __future__ import annotations

import itertools
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel

from app.core.llm import CallOptions, LlmService, Message, Usage
from app.core.pipeline import PipelineEvent
from app.tools.lesson_studio import prompts
from app.tools.lesson_studio.schemas import (
    ActivitiesSection,
    AdaptInput,
    Assessment,
    AssessmentSection,
    ChunkQuestion,
    ChunkSupport,
    Differentiation,
    GeneratedLesson,
    GenerateLessonInput,
    GoalSuggestions,
    LessonChunk,
    LessonPlan,
    OverviewSection,
    QaIssue,
    QaReport,
    RegenerateInput,
    ResourcesSection,
    ScriptSection,
    SequenceStep,
    ShapedLesson,
    ShapedSection,
    ShapeInput,
    StandardRef,
    SuggestGoalsInput,
)

KEY = "lesson-studio"

_SHORT = 200
_TEXT = 1200
#: A part of the lesson and its script (#1269): room for a detailed, timed main part.
_LONG = 6000
_LIST = 12

Sink = Callable[[PipelineEvent], Awaitable[None]]


def _clip(text: str, limit: int = _TEXT) -> str:
    text = text.strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _texts(items: list[str], limit: int = _SHORT, count: int = _LIST) -> list[str]:
    seen: dict[str, str] = {}
    for item in items:
        text = _clip(item, limit)
        if text and text.casefold() not in seen:
            seen[text.casefold()] = text
    return list(seen.values())[:count]


def _standards(items: list[StandardRef]) -> list[StandardRef]:
    kept = [
        StandardRef(code=_clip(item.code, 40), text=_clip(item.text, 400))
        for item in items
        if item.text.strip()
    ]
    return kept[:6]


def fit_minutes(minutes: list[int], total: int) -> list[int]:
    """Scales timings so they add up to the lesson exactly; every part keeps at least a minute."""
    if not minutes:
        return []
    raw = [max(1, value) for value in minutes]
    scale = total / sum(raw)
    fitted = [max(1, round(value * scale)) for value in raw]
    # Rounding drift goes to the longest part, which notices it least.
    longest = fitted.index(max(fitted))
    fitted[longest] = max(1, fitted[longest] + total - sum(fitted))
    return fitted


def _options(name: str, version: int, temperature: float) -> CallOptions:
    return CallOptions(temperature=temperature, tags={"prompt": f"{name}@{version}"})


async def _ask[T: BaseModel](
    llm: LlmService,
    schema: type[T],
    system: str,
    user: str,
    *,
    name: str,
    version: int,
    temperature: float = 0.4,
) -> tuple[T, Usage]:
    result = await llm.generate_structured(
        schema,
        [Message("system", system), Message("user", user)],
        tool=KEY,
        options=_options(name, version, temperature),
    )
    return result.value, result.usage


# --- Step 1: goals ---------------------------------------------------------------------------


async def suggest_goals(llm: LlmService, payload: SuggestGoalsInput) -> GoalSuggestions:
    value, _ = await _ask(
        llm,
        GoalSuggestions,
        prompts.GOALS_SYSTEM,
        prompts.goals_prompt(payload.context, payload.current_goal),
        name=prompts.GOALS_NAME,
        version=prompts.GOALS_VERSION,
        temperature=0.6,
    )
    return GoalSuggestions(goals=_texts(value.goals, 300, 3), standards=_standards(value.standards))


# --- Step 2: shape ---------------------------------------------------------------------------


def tidy_shape(shape: ShapedLesson, payload: ShapeInput) -> ShapedLesson:
    """The teacher's sections, in their order, with timings that fill the lesson."""
    by_phase: dict[str, list[ShapedSection]] = {}
    for section in shape.sections:
        by_phase.setdefault(section.phase, []).append(section)
    kept: list[ShapedSection] = []
    for wanted in payload.sections:
        candidates = by_phase.get(wanted.phase) or []
        found = candidates.pop(0) if candidates else None
        kept.append(
            ShapedSection(
                phase=wanted.phase,
                title=_clip((found.title if found else "") or wanted.title or wanted.phase, 80),
                minutes=(found.minutes if found else 0) or wanted.minutes or 1,
                activity=_clip(found.activity if found else wanted.teacher_notes, _LONG),
                check_for_understanding=_clip(found.check_for_understanding if found else "", 400),
            )
        )
    minutes = fit_minutes([s.minutes for s in kept], payload.context.duration_minutes)
    sections = [s.model_copy(update={"minutes": m}) for s, m in zip(kept, minutes, strict=True)]
    return ShapedLesson(
        sections=sections,
        key_vocabulary=_texts(shape.key_vocabulary, 60, 15),
        misconceptions=_texts(shape.misconceptions, 300, 6),
        improvements=_texts(shape.improvements, 300, 6),
    )


async def shape_lesson(llm: LlmService, payload: ShapeInput) -> ShapedLesson:
    value, _ = await _ask(
        llm,
        ShapedLesson,
        prompts.SHAPE_SYSTEM,
        prompts.shape_prompt(payload),
        name=prompts.SHAPE_NAME,
        version=prompts.SHAPE_VERSION,
    )
    return tidy_shape(value, payload)


# --- Step 3: the lesson, then quality assurance ------------------------------------------------


def _tidy_assessment(assessment: Assessment) -> Assessment:
    return Assessment(
        questions=[
            q.model_copy(
                update={"question": _clip(q.question, 400), "answer": _clip(q.answer, 800)}
            )
            for q in assessment.questions
            if q.question.strip() and q.answer.strip()
        ][:10],
        misconceptions=[
            m.model_copy(
                update={
                    "misconception": _clip(m.misconception, 300),
                    "correction": _clip(m.correction, 400),
                }
            )
            for m in assessment.misconceptions
            if m.misconception.strip()
        ][:8],
        exit_ticket=_clip(assessment.exit_ticket, 400),
    )


def _tidy_differentiation(value: Differentiation) -> Differentiation:
    return Differentiation(
        support=_texts(value.support, 400, 8),
        challenge=_texts(value.challenge, 400, 8),
        adaptations=[
            a.model_copy(update={"need": _clip(a.need, 80), "adaptation": _clip(a.adaptation, 400)})
            for a in value.adaptations
            if a.need.strip() and a.adaptation.strip()
        ][:12],
    )


_CHUNK_TEXT = 4000
_CHUNKS = 40


def tidy_chunks(chunks: list[LessonChunk], start: int, end: int) -> list[LessonChunk]:
    """
    A stage's chunks (#1302) in time order, inside the stage's own minutes, without empty ones.
    The stage's time can move when the timings are fitted, so chunks are moved with it.
    """
    kept = sorted(
        (c for c in chunks if c.teacher_does.strip() or c.pupils_do.strip()),
        key=lambda c: c.start,
    )[:_CHUNKS]
    if not kept:
        return []
    shift = start - kept[0].start if kept[0].start < start or kept[-1].end > end else 0
    tidied: list[LessonChunk] = []
    for chunk in kept:
        first = min(max(chunk.start + shift, start), end)
        last = min(max(chunk.end + shift, first), end)
        tidied.append(
            LessonChunk(
                start=first,
                end=last,
                title=_clip(chunk.title, 120),
                teacher_does=_clip(chunk.teacher_does, _CHUNK_TEXT),
                pupils_do=_clip(chunk.pupils_do, _CHUNK_TEXT),
                modelling=_clip(chunk.modelling, _CHUNK_TEXT),
                questions=[
                    ChunkQuestion(
                        question=_clip(q.question, 400),
                        expected_answer=_clip(q.expected_answer, 800),
                    )
                    for q in chunk.questions
                    if q.question.strip()
                ][:10],
                check_for_understanding=_clip(chunk.check_for_understanding, 600),
                support=[
                    ChunkSupport(who=_clip(s.who, 80), how=_clip(s.how, 800))
                    for s in chunk.support
                    if s.who.strip() and s.how.strip()
                ][:12],
                extension=_clip(chunk.extension, 1500),
                ta_guidance=_clip(chunk.ta_guidance, 1500),
                contingency=_clip(chunk.contingency, 1500),
            )
        )
    return tidied


def tidy_plan(plan: LessonPlan, duration: int) -> LessonPlan:
    """Clips what the schema cannot bound and makes the timings add up to the lesson."""
    steps = [s for s in plan.sequence if s.title.strip() or s.teacher_does.strip()][:10]
    minutes = fit_minutes([s.minutes for s in steps], duration)
    starts = list(itertools.accumulate(minutes, initial=0))
    sequence = [
        SequenceStep(
            phase=step.phase,
            title=_clip(step.title or step.phase, 80),
            minutes=m,
            teacher_does=_clip(step.teacher_does, _LONG),
            pupils_do=_clip(step.pupils_do, _LONG),
            check_for_understanding=_clip(step.check_for_understanding, 400),
            chunks=tidy_chunks(step.chunks, begin, begin + m),
        )
        for step, m, begin in zip(steps, minutes, starts, strict=False)
    ]
    overview = plan.overview
    return LessonPlan(
        overview=overview.model_copy(
            update={
                "title": _clip(overview.title, 120) or "Lesson",
                "summary": _clip(overview.summary, 600),
                "learning_objectives": _texts(overview.learning_objectives, 300, 5),
                "success_criteria": _texts(overview.success_criteria, 300, 6),
                "key_vocabulary": _texts(overview.key_vocabulary, 60, 15),
                "prior_knowledge": _clip(overview.prior_knowledge, 600),
            }
        ),
        sequence=sequence,
        teacher_script=[
            s.model_copy(update={"script": _clip(s.script, _LONG), "minutes": max(0, s.minutes)})
            for s in plan.teacher_script
            if s.script.strip()
        ][:10],
        pupil_activities=[
            a.model_copy(
                update={
                    "title": _clip(a.title, 120),
                    "instructions": _clip(a.instructions),
                    "support": _clip(a.support, 600),
                    "challenge": _clip(a.challenge, 600),
                }
            )
            for a in plan.pupil_activities
            if a.instructions.strip()
        ][:8],
        resources=[
            r.model_copy(update={"name": _clip(r.name, 120), "purpose": _clip(r.purpose, 300)})
            for r in plan.resources
            if r.name.strip()
        ][:12],
        differentiation=_tidy_differentiation(plan.differentiation),
        assessment=_tidy_assessment(plan.assessment),
        standards=_standards(plan.standards),
        recommendations=_texts(plan.recommendations, 400, 10),
    )


@dataclass(slots=True)
class LessonResult:
    """What a generate job returns; ``as_dict`` is what the job runner stores and streams."""

    lesson: GeneratedLesson
    usage: Usage = field(default_factory=Usage)
    prompt_version: str = f"{prompts.LESSON_NAME}@{prompts.LESSON_VERSION}"

    def as_dict(self) -> dict[str, Any]:
        return {
            "output": self.lesson.model_dump(by_alias=True),
            "usage": {
                "inputTokens": self.usage.input_tokens,
                "outputTokens": self.usage.output_tokens + self.usage.thinking_tokens,
            },
            "promptVersion": self.prompt_version,
        }


async def _noop(_: PipelineEvent) -> None:
    return None


async def generate_lesson(
    llm: LlmService, payload: GenerateLessonInput, sink: Sink = _noop
) -> LessonResult:
    duration = payload.context.duration_minutes
    await sink(PipelineEvent(stage="draft", percent=10, message="Writing your lesson"))
    draft, usage = await _ask(
        llm,
        LessonPlan,
        prompts.LESSON_SYSTEM,
        prompts.lesson_prompt(payload),
        name=prompts.LESSON_NAME,
        version=prompts.LESSON_VERSION,
    )
    plan = tidy_plan(draft, duration)
    await sink(PipelineEvent(stage="validate", percent=65, message="Checking accuracy and timings"))
    issues: list[QaIssue] = []
    try:
        report, qa_usage = await _ask(
            llm,
            QaReport,
            prompts.QA_SYSTEM,
            prompts.qa_prompt(payload, plan),
            name=prompts.QA_NAME,
            version=prompts.QA_VERSION,
            temperature=0.1,
        )
        usage = usage + qa_usage
        issues = [
            i.model_copy(
                update={
                    "section": _clip(i.section, 60),
                    "problem": _clip(i.problem, 300),
                    "correction": _clip(i.correction, 400),
                }
            )
            for i in report.issues
            if i.problem.strip()
        ][:12]
        if issues and report.plan is not None and report.plan.sequence:
            plan = tidy_plan(report.plan, duration)
    except Exception:
        issues = []
    await sink(PipelineEvent(stage="done", percent=100, message="Your lesson is ready"))
    return LessonResult(lesson=GeneratedLesson(plan=plan, qa=issues), usage=usage)


# --- Rewrite one section ------------------------------------------------------------------------

_SECTIONS: dict[str, type[BaseModel]] = {
    "overview": OverviewSection,
    "script": ScriptSection,
    "activities": ActivitiesSection,
    "resources": ResourcesSection,
    "assessment": AssessmentSection,
}


async def regenerate_section(llm: LlmService, payload: RegenerateInput) -> LessonPlan:
    """Rewrites one tab of the lesson; every other part is returned exactly as it came in."""
    schema = _SECTIONS[payload.section]
    value, _ = await _ask(
        llm,
        schema,
        prompts.SECTION_SYSTEM,
        prompts.section_prompt(payload),
        name=prompts.SECTION_NAME,
        version=prompts.SECTION_VERSION,
        temperature=0.6,
    )
    plan = payload.plan
    update: dict[str, Any] = {}
    if isinstance(value, OverviewSection):
        update = {"overview": value.overview}
        if value.sequence:
            update["sequence"] = value.sequence
    elif isinstance(value, ScriptSection):
        update = {"teacher_script": value.teacher_script}
    elif isinstance(value, ActivitiesSection):
        update = {"pupil_activities": value.pupil_activities}
    elif isinstance(value, ResourcesSection):
        update = {"resources": value.resources, "differentiation": value.differentiation}
    elif isinstance(value, AssessmentSection):
        update = {"assessment": value.assessment}
    return tidy_plan(plan.model_copy(update=update), payload.context.duration_minutes)


# --- My Lessons: adapt for another class (#1238) ---------------------------------------------


async def adapt_lesson(llm: LlmService, payload: AdaptInput) -> LessonPlan:
    """The whole lesson re-planned for the target class, then tidied like a generated one."""
    value, _ = await _ask(
        llm,
        LessonPlan,
        prompts.ADAPT_SYSTEM,
        prompts.adapt_prompt(payload),
        name=prompts.ADAPT_NAME,
        version=prompts.ADAPT_VERSION,
        temperature=0.5,
    )
    return tidy_plan(value, payload.context.duration_minutes)
