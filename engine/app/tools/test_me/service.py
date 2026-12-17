"""``test-me``: pool generation, sampling and free-text marking.

A session is five questions sampled **in PostgreSQL** from a per-topic pool (``test_me_questions``).
The pool is generated once, validated by the shared checks, and topped up in the same call when it
runs low, so the first test on a topic is the only slow one. Weakness mode draws from up to three
of the learner's weak topics at once.
"""

from __future__ import annotations

import logging
import random
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import UserContext
from app.core.errors import EngineError, NotFoundError
from app.core.llm import CallOptions, LlmService, Message
from app.core.pipeline import Finding, Item
from app.core.schemas.visual import demands_visual
from app.core.validators import (
    maths_answers,
    mcq_options,
    near_duplicates,
    reading_age,
    safety,
)
from app.hub.models import RhSubject, RhTopic, RhUnit
from app.tools.test_me import prompts
from app.tools.test_me.models import (
    add_questions,
    existing_stems,
    pool_size,
    record_outcomes,
    sample_questions,
    unseen_size,
)
from app.tools.test_me.schemas import (
    COLD_BATCH,
    POOL_TARGET,
    Band,
    MarkRequest,
    MarkResult,
    PoolInfo,
    QuestionSet,
    TestMeInput,
    TestMeQuestion,
    TestMeSession,
)

log = logging.getLogger(__name__)

KEY = "test-me"
VERSION = "0.1.0"
PROMPT_VERSION = f"{prompts.NAME}@{prompts.VERSION}"
MIN_POOL = 10
"""Below this many questions the pool is topped up before the session is served."""

DIFFICULTY_NOTES: dict[str, str] = {
    "KS1": "numbers to 20, very short sentences, concrete objects",
    "KS2": "familiar contexts, whole numbers and simple fractions",
    "KS3": "one or two steps, direct application of the objective",
    "KS4": "GCSE style: standard procedures and short problem solving",
    "KS5": "A-level style: application and reasoning",
}


class TestMeCurriculumError(EngineError):
    status_code = 422
    code = "TEST_ME_INVALID_CURRICULUM"


class TestMeNoTopicsError(EngineError):
    status_code = 422
    code = "TEST_ME_NO_TOPICS"


class TestMeEmptyPoolError(EngineError):
    status_code = 422
    code = "TEST_ME_EMPTY_POOL"


#: How many of a unit's objectives a whole-unit test carries into the prompt (#1109).
_MAX_UNIT_OBJECTIVES = 18


async def topic_context(
    session: AsyncSession, topic_id: int, *, scope: str = "topic"
) -> dict[str, Any]:
    """Topic, unit, subject and objectives straight from the hub mirror.

    With `scope="unit"` the id is a unit's (#1109) and the whole unit is the subject of the test:
    its name is what the questions are about and its topics' objectives are the syllabus. The
    returned shape is the same either way, so the prompt and the validator need no new branch —
    `topic_id` is `None` for a unit, which is what stops a whole-unit question being filed
    against a topic the learner never chose.
    """
    if scope == "unit":
        unit = await session.get(RhUnit, topic_id)
        if unit is None:
            raise NotFoundError(f"Unit {topic_id} is not in the curriculum mirror")
        subject = await session.get(RhSubject, unit.subject_id)
        name = subject.name if subject else ""
        rows = (
            await session.execute(
                select(RhTopic.objectives)
                .where(RhTopic.unit_id == unit.id)
                .order_by(RhTopic.sort_order, RhTopic.id)
            )
        ).scalars()
        objectives: list[str] = []
        for group in rows:
            for line in group or ():
                if line and line not in objectives:
                    objectives.append(line)
                if len(objectives) >= _MAX_UNIT_OBJECTIVES:
                    break
            if len(objectives) >= _MAX_UNIT_OBJECTIVES:
                break
        return {
            "topic_id": None,
            "topic": unit.name,
            "unit": unit.name,
            "subject": name,
            "objectives": tuple(objectives),
            "is_maths": "math" in name.lower(),
        }

    topic = await session.get(RhTopic, topic_id)
    if topic is None:
        raise NotFoundError(f"Topic {topic_id} is not in the curriculum mirror")
    unit = await session.get(RhUnit, topic.unit_id)
    subject = await session.get(RhSubject, unit.subject_id) if unit else None
    name = subject.name if subject else ""
    return {
        "topic_id": topic.id,
        "topic": topic.name,
        "unit": unit.name if unit else "",
        "subject": name,
        "objectives": tuple(topic.objectives),
        "is_maths": "math" in name.lower(),
    }


def items_of(questions: list[TestMeQuestion]) -> list[Item]:
    return [
        Item(
            ref=q.id,
            stem=q.stem,
            answer=q.answer,
            options=q.options,
            correct_index=q.correct_index,
            difficulty=q.difficulty,
            marks=q.marks,
            kind=q.type,
            extra={"expression": q.expression} if q.expression else {},
        )
        for q in questions
    ]


def validate(questions: list[TestMeQuestion], *, key_stage: str, is_maths: bool) -> list[Finding]:
    """The deterministic checks a pool question must pass before it is stored."""
    items = items_of(questions)
    findings: list[Finding] = []
    findings += mcq_options(items)
    findings += near_duplicates(items)
    findings += reading_age(items, key_stage)
    findings += safety(items)
    maths = maths_answers(items)
    findings += (
        [f.model_copy(update={"severity": "blocking"}) for f in maths] if is_maths else maths
    )
    for question in questions:
        """
        Test Me has no pictures (#1122).

        There is no `visual` on the schema and nothing in the renderer to draw one, so a stem
        that promises something to look at arrives as words alone and cannot be answered at all.
        The flashcards deck shipped exactly this shape of card before the check reached it
        (#1118); the same shared detector guards it here, where the tool has no way to draw even
        if it wanted to.
        """
        if demands_visual(question.stem):
            findings.append(
                Finding(
                    severity="blocking",
                    code="MISSING_VISUAL",
                    message="the stem asks the learner to look at something this tool cannot draw",
                    item_ref=question.id,
                    suggestion="rewrite it so it is answerable from the words alone",
                    validator="test-me",
                )
            )
        if not question.explanation.strip():
            findings.append(
                Finding(
                    severity="blocking",
                    code="MISSING_EXPLANATION",
                    message="every question needs a one-line explanation",
                    item_ref=question.id,
                    validator="test-me",
                )
            )
    return findings


def keep_valid(questions: list[TestMeQuestion], findings: list[Finding]) -> list[TestMeQuestion]:
    """Drops only the questions that failed. A pool is a bag, so one bad apple is not a retry."""
    blocked = {f.item_ref for f in findings if f.is_blocking and f.item_ref}
    return [q for q in questions if q.id not in blocked]


async def generate_batch(
    llm: LlmService,
    *,
    count: int,
    band: Band,
    key_stage: str,
    year_group: str,
    context: dict[str, Any],
    avoid: list[str],
    #: The unit's id when this batch is for a whole unit (#1109), used only to prefix the pool
    #: ids. A topic batch takes its prefix from the context and ignores this.
    pool_ref: int | None = None,
) -> tuple[list[TestMeQuestion], str]:
    """One model call for `count` questions; returns what survived validation and the model used."""
    prompt = prompts.pool_prompt(
        count=count,
        topic=str(context["topic"]),
        unit=str(context["unit"]),
        subject=str(context["subject"]),
        key_stage=key_stage,
        year_group=year_group,
        objectives=tuple(context["objectives"]),
        band=band,
        difficulty_notes=DIFFICULTY_NOTES.get(key_stage.upper(), DIFFICULTY_NOTES["KS3"]),
        avoid=avoid,
    )
    result = await llm.generate_structured(
        QuestionSet,
        [Message("system", prompts.SYSTEM), Message("user", prompt)],
        tool=KEY,
        options=CallOptions(temperature=0.7, tags={"prompt": PROMPT_VERSION}),
    )
    questions = result.value.questions
    """
    A whole-unit test has no topic (#1109).

    `topic_ref` is what the learner's weak spots are recorded against, so leaving it unset on a
    unit question is deliberate: filing it against a topic they never chose would teach the weak
    -spot list something untrue. A unit test simply contributes no weak spots, and the id is
    prefixed `u` so the two pools cannot collide.
    """
    topic_id = context["topic_id"]
    ref = int(topic_id) if topic_id is not None else None
    prefix = f"t{ref}" if ref is not None else f"u{pool_ref}"
    for index, question in enumerate(questions):
        question.topic_ref = ref
        question.topic_name = str(context["topic"])
        # Pool ids must be unique across batches; the model always numbers from q1.
        question.id = f"{prefix}-{random.randint(100000, 999999)}-{index}"  # noqa: S311
    findings = validate(questions, key_stage=key_stage, is_maths=bool(context["is_maths"]))
    kept = keep_valid(questions, findings)
    if not kept:
        log.warning(
            "every generated question was rejected",
            extra={"topic": topic_id, "codes": [f.code for f in findings]},
        )
    return kept, result.model


async def ensure_pool(
    db: AsyncSession,
    llm: LlmService,
    *,
    topic_id: int,
    band: Band,
    key_stage: str,
    year_group: str,
    wanted: int,
    available: int | None = None,
    #: `topic` or `unit` (#1109) — which id space `topic_id` is in.
    scope: str = "topic",
) -> tuple[int, bool]:
    """Makes sure the topic's pool can cover `wanted`; returns its size and whether it grew.

    `available` is how many of those questions the learner has not seen. A pool that is big
    enough but exhausted for this learner still grows, until it reaches `POOL_TARGET`: after that
    a repeat is better than another wait.
    """
    size = await pool_size(db, topic_id, band, PROMPT_VERSION, scope=scope)
    unseen = size if available is None else available
    if size >= max(wanted, MIN_POOL) and (unseen >= wanted or size >= POOL_TARGET):
        return size, False

    context = await topic_context(db, topic_id, scope=scope)
    avoid = await existing_stems(db, topic_id, band, PROMPT_VERSION, scope=scope)
    # A cold topic asks for a modest first batch so the learner waits once, briefly; later
    # top-ups grow the pool towards POOL_TARGET.
    target = COLD_BATCH if size == 0 else POOL_TARGET
    fresh, model = await generate_batch(
        llm,
        count=min(max(target - size, wanted), POOL_TARGET),
        band=band,
        key_stage=key_stage,
        year_group=year_group,
        context=context,
        avoid=avoid,
        pool_ref=topic_id if scope == "unit" else None,
    )
    added = await add_questions(
        db,
        scope=scope,
        topic_id=topic_id,
        band=band,
        prompt_version=PROMPT_VERSION,
        model=model,
        questions=[q.model_dump(mode="json", by_alias=True) for q in fresh],
    )
    return size + added, added > 0


def topics_for(request: TestMeInput, user: UserContext | None) -> list[tuple[str, int]]:
    """What the test draws from, as `(scope, id)` pairs.

    The chosen topic, the chosen **unit** (#1109), or up to three weak topics. A pair rather than
    a bare id because unit 42 and topic 42 are rows in different tables, and the pool has to be
    able to tell them apart — the same reason the flashcard pool carries a scope (#1040).

    Weak spots are always topics: they are recorded per topic as a learner answers, and a
    whole-unit test records none (see `generate_batch`), so there is nothing else they could be.
    """
    if request.mode == "weaknesses":
        weak = [int(t) for t in (user.weak_topic_ids or [])] if user else []
        if not weak:
            raise TestMeNoTopicsError(
                "No weak topics yet — practise a little first, or pick a topic"
            )
        return [("topic", t) for t in weak[:3]]
    if request.curriculum is None:
        raise TestMeCurriculumError("Choose a topic to be tested on")
    if request.curriculum.topic_id is not None:
        return [("topic", request.curriculum.topic_id)]
    if request.curriculum.unit_id is not None:
        return [("unit", request.curriculum.unit_id)]
    raise TestMeCurriculumError("Choose a topic or a unit to be tested on")


async def build_session(
    db: AsyncSession,
    llm: LlmService,
    request: TestMeInput,
    user: UserContext | None,
) -> TestMeSession:
    """Five questions for the learner, sampled in the database, with the pool they came from."""
    targets = topics_for(request, user)
    key_stage = request.curriculum.key_stage if request.curriculum else "KS3"
    year_group = request.curriculum.year_group if request.curriculum else ""
    per_topic = -(-request.count // len(targets))  # ceiling division

    chosen: list[TestMeQuestion] = []
    total = 0
    generated = False

    for scope, topic_id in targets:
        # What is left for this learner decides whether the pool has to grow, not its raw size.
        available = await unseen_size(
            db,
            topic_id,
            request.difficulty,
            PROMPT_VERSION,
            request.exclude_question_ids,
            scope=scope,
        )
        size, made = await ensure_pool(
            db,
            llm,
            topic_id=topic_id,
            band=request.difficulty,
            key_stage=key_stage,
            year_group=year_group,
            wanted=per_topic,
            available=available,
            scope=scope,
        )
        generated = generated or made
        total += size
        payloads = await sample_questions(
            db,
            topic_id=topic_id,
            band=request.difficulty,
            prompt_version=PROMPT_VERSION,
            count=per_topic,
            exclude=request.exclude_question_ids,
            scope=scope,
        )
        chosen += [TestMeQuestion.model_validate(p) for p in payloads]

    if not chosen:
        raise TestMeEmptyPoolError(
            "No questions could be prepared for this topic yet — try again in a moment",
            details={"topics": [ref for _, ref in targets]},
        )

    random.shuffle(chosen)
    return TestMeSession(
        mode=request.mode,
        questions=chosen[: request.count],
        pool=PoolInfo(
            topics=[ref for _, ref in targets],
            # Every target in one session shares a scope: a test is either a topic (or three weak
            # ones) or a single unit, never a mix.
            scope=targets[0][0],
            size=total,
            generated=generated,
            prompt_version=PROMPT_VERSION,
        ),
    )


async def record_results(db: AsyncSession, outcomes: dict[str, bool]) -> None:
    """How each question actually performed, so weak questions can be spotted and retired."""
    await record_outcomes(db, outcomes, prompt_version=PROMPT_VERSION)


async def mark(llm: LlmService, request: MarkRequest) -> MarkResult:
    """The judge for a short answer the server could not mark by comparing text."""
    result = await llm.generate_structured(
        MarkResult,
        [
            Message("system", prompts.MARK_SYSTEM),
            Message(
                "user",
                prompts.mark_prompt(
                    stem=request.stem,
                    expected=request.expected,
                    given=request.given,
                    key_stage=request.key_stage,
                    topic=request.topic,
                ),
            ),
        ],
        tool=KEY,
        purpose="validate",
        options=CallOptions(temperature=0.0, tags={"stage": "mark"}),
    )
    return result.value


__all__ = [
    "KEY",
    "MIN_POOL",
    "PROMPT_VERSION",
    "VERSION",
    "TestMeCurriculumError",
    "TestMeEmptyPoolError",
    "TestMeNoTopicsError",
    "build_session",
    "ensure_pool",
    "generate_batch",
    "keep_valid",
    "mark",
    "record_results",
    "topic_context",
    "topics_for",
    "validate",
]
