"""``english-hub`` quizzes: AI quick checks and a final quiz from the imported text (#927).

A **check** covers one part (an act) and holds 5-7 questions; it is written from that act's full
text, so it cannot ask about anything later. The **final** quiz covers the whole text and holds
10-15; the whole text is too long for one prompt, so it is written from each scene's recap and
noted lines.

Every question is checked before it is kept: four distinct options, exactly one correct, a scene
key inside the unit asked for, no near-duplicates, nothing unsafe. What fails is dropped; if too
few survive, the model is asked once more for the shortfall, and a quiz that still falls short is
refused rather than shipped thin. Everything is a draft an admin reviews (#928 stores it).
"""

from __future__ import annotations

import asyncio
import logging
import random
from collections.abc import Awaitable, Callable

from app.core.errors import EngineError
from app.core.llm import CallOptions, LlmService, Message
from app.core.llm.types import Usage
from app.core.pipeline import Finding, Item, PipelineEvent, PipelineResult
from app.core.validators import mcq_options, near_duplicates, safety
from app.tools.english_hub import prompts
from app.tools.english_hub.schemas import (
    OPTIONS_PER_QUESTION,
    QUESTION_COUNTS,
    DraftQuestion,
    HubQuiz,
    QuizDraft,
    QuizInput,
    QuizOption,
    QuizQuestion,
    QuizScene,
    QuizSet,
    QuizSetInput,
)

log = logging.getLogger(__name__)

KEY = "english-hub"
PROMPT_VERSION = f"{prompts.QUIZ_NAME}@{prompts.QUIZ_VERSION}"
FINAL_KEY = "final"
LETTERS = "abcdefgh"

Sink = Callable[[PipelineEvent], Awaitable[None]]


class QuizTooShortError(EngineError):
    """Not enough questions passed the checks to make the quiz."""

    status_code = 422
    code = "ENGLISH_HUB_QUIZ_TOO_SHORT"


def _blocking(code: str, message: str, ref: str) -> Finding:
    return Finding(severity="blocking", code=code, message=message, item_ref=ref, validator=KEY)


def unit_of(request: QuizInput) -> tuple[str, str, list[QuizScene]]:
    """The quiz key, the unit's label and the scenes it covers."""
    if request.kind == "check":
        part = next(p for p in request.parts if p.key == request.unit_key)
        return part.key, part.label, part.scenes
    return FINAL_KEY, request.article_title, [s for p in request.parts for s in p.scenes]


def wanted(request: QuizInput) -> int:
    low, high = QUESTION_COUNTS[request.kind]
    return max(low, min(high, request.count or high))


def items_of(drafts: list[DraftQuestion]) -> list[Item]:
    return [
        Item(
            ref=f"q{i}",
            stem=d.prompt,
            options=d.options,
            correct_index=d.correct_index,
            answer=d.options[d.correct_index] if 0 <= d.correct_index < len(d.options) else None,
            kind="mcq",
        )
        for i, d in enumerate(drafts)
    ]


def validate(drafts: list[DraftQuestion], scene_keys: set[str], avoid: list[str]) -> list[Finding]:
    """Blocking findings per question (``item_ref`` = ``q<index>``)."""
    items = items_of(drafts)
    findings = mcq_options(items, min_options=OPTIONS_PER_QUESTION)
    findings += near_duplicates(items)
    findings += safety(items)
    seen = {" ".join(a.casefold().split()) for a in avoid}
    for i, draft in enumerate(drafts):
        ref = f"q{i}"
        if len(draft.options) != OPTIONS_PER_QUESTION:
            findings.append(_blocking("OPTION_COUNT", "a question needs exactly four options", ref))
        if draft.scene_key not in scene_keys:
            findings.append(
                _blocking(
                    "SCENE_OUTSIDE_UNIT", "the question is not about a scene in this unit", ref
                )
            )
        if not draft.prompt.strip() or not draft.explanation.strip():
            findings.append(
                _blocking("INCOMPLETE", "a question needs a prompt and an explanation", ref)
            )
        prompt = " ".join(draft.prompt.casefold().split())
        if prompt in seen:
            findings.append(_blocking("REPEATED", "this question is already in use", ref))
        seen.add(prompt)
    return findings


def keep_valid(drafts: list[DraftQuestion], findings: list[Finding]) -> list[DraftQuestion]:
    blocked = {f.item_ref for f in findings if f.is_blocking}
    return [d for i, d in enumerate(drafts) if f"q{i}" not in blocked]


def to_question(draft: DraftQuestion, index: int, quiz_key: str) -> QuizQuestion:
    """Shuffle the options (the model favours one position for the answer) and letter them.

    Seeded by the quiz and the prompt, so the same draft always comes out the same way.
    """
    order = list(range(len(draft.options)))
    random.Random(f"{quiz_key}:{draft.prompt}").shuffle(order)  # noqa: S311
    options = [
        QuizOption(id=LETTERS[pos], label=draft.options[i].strip()) for pos, i in enumerate(order)
    ]
    answer = LETTERS[order.index(draft.correct_index)]
    return QuizQuestion(
        id=f"q{index + 1}",
        tag=draft.tag,
        prompt=draft.prompt.strip(),
        options=options,
        answer_id=answer,
        explanation=draft.explanation.strip(),
        takeaway=draft.takeaway.strip() or None,
        scene_key=draft.scene_key,
    )


async def _ask(
    llm: LlmService,
    request: QuizInput,
    label: str,
    scenes: list[QuizScene],
    count: int,
    avoid: list[str],
) -> tuple[list[DraftQuestion], Usage]:
    prompt = prompts.quiz_prompt(
        article_title=request.article_title,
        kind=request.kind,
        unit_label=label,
        scenes=scenes,
        count=count,
        avoid=avoid,
    )
    result = await llm.generate_structured(
        QuizDraft,
        [Message("system", prompts.QUIZ_SYSTEM), Message("user", prompt)],
        tool=KEY,
        options=CallOptions(temperature=0.6, tags={"prompt": PROMPT_VERSION, "quiz": request.kind}),
    )
    return result.value.questions, result.usage


async def build_quiz(llm: LlmService, request: QuizInput) -> PipelineResult[HubQuiz]:
    """One quiz: ask, check, top up once if short, refuse if still short."""
    key, label, scenes = unit_of(request)
    if not scenes:
        raise QuizTooShortError(f"{label} has no scenes to ask about")
    scene_keys = {s.key for s in scenes}
    low, high = QUESTION_COUNTS[request.kind]
    want = wanted(request)

    drafts, usage = await _ask(llm, request, label, scenes, want, request.avoid)
    findings = validate(drafts, scene_keys, request.avoid)
    kept = keep_valid(drafts, findings)
    warnings: list[str] = []

    if len(kept) < low:
        avoid = request.avoid + [d.prompt for d in kept]
        more, more_usage = await _ask(llm, request, label, scenes, want - len(kept), avoid)
        usage = usage + more_usage
        more_findings = validate(more, scene_keys, avoid)
        findings += more_findings
        kept += keep_valid(more, more_findings)
        warnings.append("Some questions failed the checks and were rewritten")

    if len(kept) < low:
        log.warning(
            "quiz too short after top-up",
            extra={"quiz": key, "kept": len(kept), "codes": [f.code for f in findings]},
        )
        raise QuizTooShortError(
            f"Only {len(kept)} questions passed the checks; a {request.kind} needs {low}",
            details={"codes": sorted({f.code for f in findings})},
        )

    questions = [to_question(d, i, key) for i, d in enumerate(kept[:high])]
    title = f"Quick Check: {label}" if request.kind == "check" else f"Final Quiz: {label}"
    quiz = HubQuiz(key=key, kind=request.kind, title=title, questions=questions, warnings=warnings)
    advisory = [f.model_copy(update={"severity": "advisory"}) for f in findings]
    return PipelineResult(
        output=quiz,
        findings=advisory,
        repairs=1 if warnings else 0,
        cached=False,
        usage=usage,
        prompt_version=PROMPT_VERSION,
    )


async def _noop(_: PipelineEvent) -> None:
    return None


async def build_quiz_set(
    llm: LlmService, request: QuizSetInput, sink: Sink | None = None
) -> PipelineResult[QuizSet]:
    """A check per part and the final quiz. A quiz that fails costs a warning, not the set."""
    emit = sink or _noop
    jobs: list[QuizInput] = [
        QuizInput(
            article_title=request.article_title, kind="check", unit_key=p.key, parts=request.parts
        )
        for p in request.parts
    ]
    if request.include_final:
        jobs.append(
            QuizInput(article_title=request.article_title, kind="final", parts=request.parts)
        )

    await emit(PipelineEvent(stage="draft", percent=5, message=f"Writing {len(jobs)} quizzes"))
    results: list[HubQuiz | None] = [None] * len(jobs)
    warnings: list[str] = []
    usage = Usage()
    findings: list[Finding] = []
    done = 0
    lock = asyncio.Lock()
    gate = asyncio.Semaphore(3)

    async def one(index: int, job: QuizInput) -> None:
        nonlocal done, usage
        async with gate:
            try:
                result = await build_quiz(llm, job)
                results[index] = result.output
                usage = usage + result.usage
                findings.extend(result.findings)
            except Exception as exc:  # one quiz's failure costs that quiz, not the set
                label = job.unit_key if job.kind == "check" else FINAL_KEY
                log.warning("quiz failed", extra={"quiz": label, "reason": str(exc)})
                warnings.append(f"{label}: the quiz could not be written")
        async with lock:
            done += 1
            await emit(
                PipelineEvent(
                    stage="draft",
                    percent=5 + int(90 * done / len(jobs)),
                    message=f"{done} of {len(jobs)} quizzes written",
                )
            )

    await asyncio.gather(*(one(i, job) for i, job in enumerate(jobs)))
    quizzes = [q for q in results if q is not None]
    await emit(PipelineEvent(stage="done", percent=100, message="Quizzes ready for review"))
    return PipelineResult(
        output=QuizSet(quizzes=quizzes, warnings=warnings),
        findings=findings,
        repairs=0,
        cached=False,
        usage=usage,
        prompt_version=PROMPT_VERSION,
    )


def set_summary(request: QuizSetInput) -> dict[str, object]:
    """What the job row records: the shape of the request, not the whole text."""
    return {
        "articleTitle": request.article_title,
        "parts": [p.key for p in request.parts],
        "includeFinal": request.include_final,
    }


__all__ = [
    "FINAL_KEY",
    "PROMPT_VERSION",
    "QuizTooShortError",
    "build_quiz",
    "build_quiz_set",
    "keep_valid",
    "set_summary",
    "to_question",
    "unit_of",
    "validate",
    "wanted",
]
