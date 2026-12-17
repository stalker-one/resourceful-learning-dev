"""``revision-roulette``: pick a topic worth revising, and one task that fits the time.

The whole hot path is PostgreSQL and arithmetic. Candidate topics come from the Resource Hub
mirror for the chosen subjects and the learner's curriculum position; each one gets a weight from
what the learning profile knows (weak topics count for much more, recently practised ones for
much less), and one is drawn with those weights. The model is only ever asked for the
"Did you know?" line, in the background, for the next spin.
"""

from __future__ import annotations

import logging
import random
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import UserContext
from app.core.errors import EngineError
from app.core.llm import CallOptions, LlmService, Message
from app.hub.models import RhAvailability, RhSubject, RhTopic, RhUnit
from app.tools.revision_roulette.models import read_blurb, write_blurb
from app.tools.revision_roulette.prompts import BLURB_SYSTEM, BLURB_VERSION, blurb_prompt
from app.tools.revision_roulette.schemas import Activity, SpinInput, SpinResult, Task, TaskKind

log = logging.getLogger(__name__)

KEY = "revision-roulette"

#: How much more likely a weak topic is than an ordinary one.
WEAK_WEIGHT = 4.0
#: A topic the learner has never touched — the point of the tool is to widen the net.
FRESH_WEIGHT = 1.8
#: Practised in the last few days: still possible, but it should not dominate a spin.
RECENT_WEIGHT = 0.3
#: One spin in six hides what it is until the learner opens it.
MYSTERY_CHANCE = 1 / 6


class RouletteNoTopicsError(EngineError):
    status_code = 422
    code = "ROULETTE_NO_TOPICS"


@dataclass(frozen=True, slots=True)
class Candidate:
    topic_id: int
    topic_name: str
    unit_id: int
    unit_name: str
    subject_id: int
    subject_name: str
    objectives: tuple[str, ...]
    #: The year group this topic's unit is published under (#400). A learner may spin without
    #: choosing a year (#282), and then the request has none to pass on — but the wheel still
    #: lands on a real unit, and the mirror knows which year that unit belongs to. Without this
    #: the next tool opened with every field filled in except Year.
    year_group: str = ""


async def candidates(
    session: AsyncSession, request: SpinInput, *, exclude_seen: bool = True
) -> list[Candidate]:
    """Every topic the wheel may land on, from the mirror.

    A learner who built their own wheel (#198) gets only the units they chose; otherwise it is
    everything their subjects offer at this key stage and year.
    """
    stmt = (
        select(RhTopic, RhUnit, RhSubject)
        .join(RhUnit, RhTopic.unit_id == RhUnit.id)
        .join(RhSubject, RhUnit.subject_id == RhSubject.id)
        .where(RhSubject.id.in_(request.subject_ids))
    )
    if request.unit_ids:
        stmt = stmt.where(RhUnit.id.in_(request.unit_ids))
    if request.key_stage or request.year_group:
        edges = select(RhAvailability.unit_id).where(
            RhAvailability.subject_id.in_(request.subject_ids),
            RhAvailability.unit_id.is_not(None),
        )
        if request.key_stage:
            edges = edges.where(RhAvailability.key_stage_code == request.key_stage)
        if request.year_group:
            edges = edges.where(RhAvailability.year_group_code == request.year_group)
        stmt = stmt.where(RhUnit.id.in_(edges))
    if exclude_seen and request.exclude_topic_ids:
        stmt = stmt.where(RhTopic.id.notin_(request.exclude_topic_ids))

    rows = (await session.execute(stmt)).all()
    years = await _years_by_unit(session, {unit.id for _, unit, _ in rows}, request.key_stage)
    return [
        Candidate(
            topic_id=topic.id,
            topic_name=topic.name,
            unit_id=unit.id,
            unit_name=unit.name,
            subject_id=subject.id,
            subject_name=subject.name,
            objectives=tuple(topic.objectives or ()),
            year_group=request.year_group or years.get(unit.id, ""),
        )
        for topic, unit, subject in rows
    ]


async def _years_by_unit(
    session: AsyncSession, unit_ids: set[int], key_stage: str
) -> dict[int, str]:
    """Each unit's year group, so a spin can say which year it landed in (#400).

    A separate query rather than a join into the pool above: a unit published under two key
    stages has two availability rows, and joining would put its topics on the wheel twice and
    quietly double their chance of coming up. The pool decides what can be picked; this only
    labels it.

    Where a unit is listed in several years, the lowest is taken so the choice is stable rather
    than down to row order. No unit in the live mirror is in more than one year per key stage,
    so today that branch never runs.
    """
    if not unit_ids:
        return {}
    stmt = select(RhAvailability.unit_id, RhAvailability.year_group_code).where(
        RhAvailability.unit_id.in_(unit_ids),
        RhAvailability.year_group_code.is_not(None),
    )
    if key_stage:
        stmt = stmt.where(RhAvailability.key_stage_code == key_stage)
    years: dict[int, str] = {}
    for unit_id, year_group in (await session.execute(stmt)).all():
        if unit_id is None:
            continue
        known = years.get(unit_id)
        if known is None or year_group < known:
            years[unit_id] = year_group
    return years


def weigh(candidate: Candidate, *, weak: set[int], recent: set[int]) -> tuple[float, str]:
    """A topic's weight, and the sentence explaining why it came up."""
    if candidate.topic_id in weak:
        return WEAK_WEIGHT, "You have been getting this one wrong — worth another look."
    if candidate.topic_id in recent:
        return RECENT_WEIGHT, "You practised this recently; a quick check keeps it fresh."
    return FRESH_WEIGHT, "You have not practised this one yet."


def choose(
    pool: list[Candidate],
    *,
    weak: set[int],
    recent: set[int],
    rng: random.Random | None = None,
) -> tuple[Candidate, str]:
    """Weighted draw. Deterministic given an `rng`, which is what the tests use."""
    if not pool:
        raise RouletteNoTopicsError("No topics are available for those subjects yet")
    weights: list[float] = []
    reasons: list[str] = []
    for candidate in pool:
        weight, reason = weigh(candidate, weak=weak, recent=recent)
        weights.append(weight)
        reasons.append(reason)
    picked = (rng or random).choices(range(len(pool)), weights=weights, k=1)[0]
    return pool[picked], reasons[picked]


def _curriculum_query(candidate: Candidate, request: SpinInput) -> str:
    """The curriculum position as query parameters, so a tool opens ready to go.

    The year comes from the topic the wheel landed on, falling back to the one asked for
    (#400). Reading the request first left Test Me with an empty Year dropdown on every spin
    where the learner had not picked one — which is most of them, since picking one is optional.
    """
    parts = [
        f"keyStage={request.key_stage}",
        f"yearGroup={candidate.year_group or request.year_group}",
        f"subjectId={candidate.subject_id}",
        f"unitId={candidate.unit_id}",
        f"topicId={candidate.topic_id}",
    ]
    return "&".join(part for part in parts if not part.endswith("="))


def compose_task(
    candidate: Candidate, request: SpinInput, rng: random.Random | None = None
) -> Task:
    """One task that fits the time, and lands on a page that exists today.

    Five minutes is a quick test; ten is a test of ten; twenty is a worksheet to work through.
    Flashcards and videos are in the spec but not in the product yet, so the roulette never
    promises them.
    """
    random_ = rng or random
    query = _curriculum_query(candidate, request)
    objective = candidate.objectives[0] if candidate.objectives else candidate.topic_name

    """
    A dare, not an exam paper (#1122).

    The roulette hands the learner to Test Me, so the questions are the same questions — which
    is fine, and is the point of having one pool. What made it *feel* like a test was the copy
    around them: "Five quick questions on Fractions. No notes." is a worksheet instruction read
    aloud.

    A spin is a challenge somebody took on, so it is written as one: second person, the topic
    named like an opponent, and the time said as a limit rather than a duration. Nothing about
    the questions changes.
    """
    if request.minutes <= 5:
        kind: TaskKind = "5 questions"
        activity = Activity(type="test-me", ref=str(candidate.topic_id), url=f"/test-me?{query}")
        blurb = f"{candidate.topic_name}, five questions, five minutes. Closed book."
    elif request.minutes <= 10:
        kind = "solve a problem"
        activity = Activity(
            type="test-me", ref=str(candidate.topic_id), url=f"/test-me?{query}&count=10"
        )
        blurb = f"Ten on {candidate.topic_name}. Take your time and get them right."
    else:
        kind = "explain a concept"
        activity = Activity(
            type="worksheet",
            ref=str(candidate.topic_id),
            url=f"/worksheets/new?{query}&minutes=20",
        )
        blurb = f"Twenty minutes on {candidate.topic_name}, on paper: {objective}"

    if random_.random() < MYSTERY_CHANCE:
        kind = "mystery challenge"
        # Still says "mystery": the whole point is that the learner does not know what they have
        # taken on until they open it, and a test asserts the word survives any rewording.
        blurb = f"A mystery on {candidate.topic_name}. No clues until you open it."

    return Task(kind=kind, minutes=request.minutes, activity=activity, blurb=blurb)


def fallback_blurb(candidate: Candidate) -> str:
    """What a cold topic says while the model is asked for something better."""
    if candidate.objectives:
        return f"{candidate.topic_name}: {candidate.objectives[0]}"
    return f"{candidate.topic_name} sits in {candidate.unit_name} ({candidate.subject_name})."


async def generate_blurb(llm: LlmService, candidate: Candidate, key_stage: str) -> tuple[str, str]:
    """One "Did you know?" line. Off the hot path: only ever called in the background."""
    reply = await llm.generate_text(
        [
            Message("system", BLURB_SYSTEM),
            Message(
                "user",
                blurb_prompt(
                    topic=candidate.topic_name,
                    unit=candidate.unit_name,
                    subject=candidate.subject_name,
                    key_stage=key_stage,
                    objectives=list(candidate.objectives),
                ),
            ),
        ],
        tool=KEY,
        options=CallOptions(temperature=0.8, tags={"prompt": BLURB_VERSION}),
    )
    text = " ".join(reply.text.split())[:240]
    return text, reply.model


async def warm_blurb(
    session: AsyncSession, llm: LlmService, candidate: Candidate, key_stage: str
) -> None:
    """Fill the cache for the next spin on this topic. Never allowed to fail a request."""
    try:
        if await read_blurb(session, candidate.topic_id, BLURB_VERSION) is not None:
            return
        text, model = await generate_blurb(llm, candidate, key_stage)
        if not text:
            return
        await write_blurb(
            session,
            topic_id=candidate.topic_id,
            prompt_version=BLURB_VERSION,
            blurb=text,
            model=model,
        )
    except Exception as exc:  # a missing blurb is never worth failing anything over
        log.info("roulette blurb not cached: %s", exc)


async def spin(
    session: AsyncSession,
    request: SpinInput,
    user: UserContext | None,
    rng: random.Random | None = None,
) -> tuple[SpinResult, Candidate, bool]:
    """The spin: the result, the topic it landed on, and whether its blurb still has to be made."""
    pool = await candidates(session, request)
    if not pool and request.exclude_topic_ids:
        # A wheel of five segments runs out after five spins; going round again beats an error.
        pool = await candidates(session, request, exclude_seen=False)
    weak = set(user.weak_topic_ids or []) if user else set()
    recent = set(request.recent_topic_ids)
    candidate, reason = choose(pool, weak=weak, recent=recent, rng=rng)

    cached = await read_blurb(session, candidate.topic_id, BLURB_VERSION)
    result = SpinResult(
        subject_id=candidate.subject_id,
        subject_name=candidate.subject_name,
        unit_id=candidate.unit_id,
        unit_name=candidate.unit_name,
        topic_id=candidate.topic_id,
        topic=candidate.topic_name,
        task=compose_task(candidate, request, rng),
        did_you_know=cached or fallback_blurb(candidate),
        reason=reason,
    )
    return result, candidate, cached is None
