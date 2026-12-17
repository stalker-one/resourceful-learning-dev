"""Generation context for ``worksheet-builder`` from the Resource Hub mirror (ADR-0002).

Topic, unit, subject and objectives come from ``rh_*``; difficulty descriptors and exam-board
notes are small, explicit tables here; slide chunks attach with the RAG work (#43) — ``chunks``
is empty until then and the prompt says nothing about slides when it is. Weak-area topics come
from the user context the server signed (``weak_areas``) when the request asks for them.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field

from sqlalchemy import Row, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql.elements import ColumnElement

from app.core.auth import UserContext
from app.core.errors import NotFoundError
from app.hub.models import RhDocumentChunk, RhResource, RhSubject, RhTopic, RhUnit
from app.tools.worksheet_builder.schemas import WorksheetInput

log = logging.getLogger(__name__)

# What "foundation" / "higher" mean at each key stage, in words the model can act on.
DIFFICULTY_DESCRIPTORS: dict[str, dict[str, str]] = {
    "KS1": {
        "foundation": "single-step, concrete objects, numbers to 20, very short sentences",
        "higher": "two steps, numbers to 100, a simple reasoning sentence",
    },
    "KS2": {
        "foundation": "one or two steps, familiar contexts, whole numbers and simple fractions",
        "higher": "multi-step problems, explain-your-reasoning prompts, fractions/decimals",
    },
    "KS3": {
        "foundation": "one or two steps, direct application of the objective, scaffolded",
        "higher": "multi-step, algebraic or abstract, requires justification",
    },
    "KS4": {
        "foundation": "GCSE grades 1-5 style: standard procedures, structured questions",
        "higher": "GCSE grades 6-9 style: problem solving, proof, unfamiliar contexts",
    },
    "KS5": {
        "foundation": "AS-level standard application",
        "higher": "A-level synoptic, extended reasoning",
    },
}

EXAM_BOARD_NOTES: dict[str, str] = {
    "AQA": "AQA style: command words (work out, show that, prove), marks in brackets, "
    "structured parts (a)(b)(c).",
    "EDEXCEL": "Edexcel style: 'You must show your working', diagrams 'not drawn accurately'.",
    "OCR": "OCR style: context-led questions, clear mark allocation per part.",
    "WJEC": "WJEC/Eduqas style: bilingual-friendly plain wording, stepped parts.",
}


#: How much curriculum material is worth carrying. Enough to show what a lesson here covers
#: and in what words, few enough that the reference does not crowd out the instructions.
_MAX_CHUNKS = 4
_MAX_TITLES = 8
#: Rows read to fill those chunks. The hub publishes the same worksheet more than once — a Word
#: original and its PDF export, or a sheet listed under two topics — so repeats are the norm and
#: there has to be something to replace them with.
_CHUNK_CANDIDATES = _MAX_CHUNKS * 6
#: How much of a chunk has to match for it to count as the same material.
_SAME_TEXT_PREFIX = 300


async def _chunks(
    session: AsyncSession, where: ColumnElement[bool]
) -> list[Row[tuple[str, str, str]]]:
    """Up to `_MAX_CHUNKS` *distinct* chunks, one resource's opening before the next's.

    Four copies of one opening paragraph is the whole grounding budget spent on nothing, and
    that is what ordering by ordinal across duplicate resources gives on a topic whose
    worksheet was published twice. Candidates are read wide and the repeats dropped.
    """
    rows = (
        await session.execute(
            select(RhDocumentChunk.text, RhResource.title, RhResource.resource_type)
            .join(RhResource, RhResource.id == RhDocumentChunk.resource_id)
            .where(where)
            .order_by(RhDocumentChunk.ordinal, RhDocumentChunk.resource_id)
            .limit(_CHUNK_CANDIDATES)
        )
    ).all()

    out: list[Row[tuple[str, str, str]]] = []
    seen: set[str] = set()
    for row in rows:
        key = " ".join(row[0].split())[:_SAME_TEXT_PREFIX].casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(row)
        if len(out) >= _MAX_CHUNKS:
            break
    return out


#: How many objectives a whole-unit sheet carries into the prompt (#1109). A unit of thirty
#: topics would otherwise spend the budget on a syllabus and leave none for the references.
_MAX_UNIT_OBJECTIVES = 18


async def _unit_objectives(session: AsyncSession, unit_id: int) -> tuple[str, ...]:
    """Every objective in the unit, in teaching order, to the cap.

    A whole-unit sheet has no single topic to take objectives from, so it takes the unit's — read
    in `sort_order` so the sheet follows the order a class meets them, not the order the rows
    happen to come back in.
    """
    rows = (
        await session.execute(
            select(RhTopic.objectives)
            .where(RhTopic.unit_id == unit_id)
            .order_by(RhTopic.sort_order, RhTopic.id)
        )
    ).scalars()
    out: list[str] = []
    for objectives in rows:
        for line in objectives or ():
            if line and line not in out:
                out.append(line)
            if len(out) >= _MAX_UNIT_OBJECTIVES:
                return tuple(out)
    return tuple(out)


async def hub_references(
    session: AsyncSession, *, topic_id: int | None, unit_id: int | None
) -> tuple[str, ...]:
    """What the curriculum already teaches on this topic, from the mirror (#399).

    The engine knew a topic as a name and nothing else, so every sheet was written from the
    model's recall and drifted from what a class is actually taught. `rh_document_chunks` holds
    the text of the hub's own worksheets and lesson slides, indexed by topic at sync time.

    Chunks for the exact topic come first; where a topic has none, the unit's own material is
    better than nothing. This is a lookup, not a search — the topic is already known, so there
    is no query to embed and no way for a nearest-neighbour to return the wrong lesson.

    The budget is spread across resources rather than spent on one. Ordering by ``ordinal``
    before ``resource_id`` takes the opening chunk of each of several resources instead of four
    consecutive chunks of whichever has the lowest id — and the opening of a deck or a worksheet
    is where its title and objectives are, so a topic taught by both contributes both.

    Never a blocker: a mirror with nothing for this topic gives an empty tuple and the sheet is
    written exactly as it was before.
    """
    try:
        # A whole-unit sheet (#1109) has no topic, so the unit's own material is the material —
        # not a fallback for a topic that happened to have none.
        rows = (
            await _chunks(session, RhDocumentChunk.topic_id == topic_id)
            if topic_id is not None
            else []
        )
        if not rows and unit_id is not None:
            rows = await _chunks(session, RhDocumentChunk.unit_id == unit_id)
        if rows:
            return tuple(
                f"From the {kind} \u201c{title}\u201d:\n{text}" for text, title, kind in rows
            )

        # No text indexed yet — the titles alone still say what this topic covers.
        named = (
            await session.execute(
                select(RhResource.resource_type, RhResource.title, RhResource.description)
                .where(
                    RhResource.topic_id == topic_id
                    if topic_id is not None
                    else RhResource.unit_id == unit_id
                )
                .limit(_MAX_TITLES)
            )
        ).all()
        return tuple(
            f"{kind}: {title}"
            + (f" - {' '.join((description or '').split())[:200]}" if description else "")
            for kind, title, description in named
        )
    except Exception:
        log.warning("curriculum references unavailable; writing the sheet without them")
        return ()


@dataclass(frozen=True, slots=True)
class WorksheetContext:
    #: `None` when the sheet covers a whole unit (#1109). `topic_name` is still the thing the
    #: sheet is about, and for a unit-level sheet it is the unit's name — every consumer wants
    #: "what is this about", and for a whole unit that is the unit.
    topic_id: int | None
    topic_name: str
    unit_id: int
    unit_name: str
    subject_id: int
    subject_name: str
    objectives: tuple[str, ...]
    key_stage: str
    year_group: str
    difficulty_notes: str
    exam_board_notes: str
    weak_areas: tuple[str, ...] = ()
    chunks: tuple[str, ...] = field(default_factory=tuple)

    @property
    def is_maths(self) -> bool:
        return "math" in self.subject_name.lower()

    @property
    def cache_tag(self) -> str:
        """What the model cache keys this sheet on (#1109).

        It was `str(topic_id)`, which for a whole-unit sheet is the string `"None"` — so every
        unit sheet in the product would have shared one cache entry and a Year 1 maths unit could
        have been served a GCSE chemistry sheet. Prefixed like the flashcards pool key, so a unit
        and a topic that happen to share an id cannot collide either.
        """
        return f"t{self.topic_id}" if self.topic_id is not None else f"u{self.unit_id}"


async def build_context(
    session: AsyncSession, request: WorksheetInput, user: UserContext | None = None
) -> WorksheetContext:
    ref = request.curriculum

    """
    A topic, or the whole unit (#1109).

    With a topic the unit comes from it, which is what `topic.unit_id` has always been for.
    Without one the unit is the subject of the sheet: its name is what the sheet is about, and
    its topics' objectives are the syllabus to write from — all of them, because covering the
    unit is the point, capped so a thirty-topic unit cannot crowd out the rest of the prompt.
    """
    topic: RhTopic | None = None
    if ref.topic_id is not None:
        topic = await session.get(RhTopic, ref.topic_id)
        if topic is None:
            raise NotFoundError(f"Topic {ref.topic_id} is not in the curriculum mirror")
        unit = await session.get(RhUnit, topic.unit_id)
    else:
        unit = await session.get(RhUnit, ref.unit_id)
        if unit is None:
            raise NotFoundError(f"Unit {ref.unit_id} is not in the curriculum mirror")

    if topic is not None:
        about_id: int | None = topic.id
        about_name = topic.name
        unit_id = topic.unit_id
        objectives = tuple(topic.objectives)
    else:
        assert unit is not None  # the branch above raises when it is missing
        about_id = None
        about_name = unit.name
        unit_id = unit.id
        objectives = await _unit_objectives(session, unit.id)

    subject = await session.get(RhSubject, unit.subject_id) if unit else None
    descriptors = DIFFICULTY_DESCRIPTORS.get(ref.key_stage.upper(), DIFFICULTY_DESCRIPTORS["KS3"])
    if request.difficulty == "mixed":
        difficulty_notes = (
            f"foundation = {descriptors['foundation']}; higher = {descriptors['higher']}; "
            "roughly half of each, easier first"
        )
    else:
        difficulty_notes = f"{request.difficulty} = {descriptors[request.difficulty]}"
    weak = tuple(user.weak_areas or ()) if (request.weak_areas and user) else ()
    # What the hub already publishes for this topic (#399). Until this, `chunks` was declared
    # and never assigned: the model got six strings and wrote the rest from recall.
    chunks = await hub_references(session, topic_id=about_id, unit_id=unit_id)
    return WorksheetContext(
        topic_id=about_id,
        topic_name=about_name,
        unit_id=unit_id,
        unit_name=unit.name if unit else "",
        subject_id=unit.subject_id if unit else ref.subject_id,
        subject_name=subject.name if subject else "",
        objectives=objectives,
        key_stage=ref.key_stage,
        year_group=ref.year_group,
        difficulty_notes=difficulty_notes,
        exam_board_notes=EXAM_BOARD_NOTES.get((ref.exam_board or "").upper(), ""),
        weak_areas=weak,
        chunks=chunks,
    )


__all__ = [
    "DIFFICULTY_DESCRIPTORS",
    "EXAM_BOARD_NOTES",
    "WorksheetContext",
    "build_context",
    "hub_references",
]
