"""How long → how many, and which sections the sheet is made of.

Minutes per question depend on purpose, difficulty and the key stage; 20 minutes of mixed KS3
practice comes to 12 questions (the spec's reference). A seven year old does not answer twelve
questions in twenty minutes and a KS1 page does not hold them, so the key-stage tokens (#192)
set both the pace and how many questions a page is allowed.

The sections are the key stage's own (#193-#197) — *Quick Start* at KS2, *Retrieval* at GCSE —
and a short sheet uses fewer of them rather than putting one question under each heading. Ids
stay A/B/C so the renderer, the validator and the repair step can address them.

Unless a school has arranged its own blocks (#263). Then the plan is that arrangement: one
section per placed block, in that order, each asked for as what it is — four options for a
multiple choice block, a gap to fill for fill in the blanks, a figure for a picture question.
The sheet is what the teacher laid out rather than what the key stage would have chosen, and
because the plan and the page are built from the same list nothing is generated that is not
printed and nothing is printed that was not asked for.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.core.render.blocks import BLOCKS, shows
from app.core.render.key_stage import SECTION_IDS, KeyStageTokens, SectionTemplate, tokens_for
from app.core.render.template import BlockChoice
from app.tools.worksheet_builder.schemas import ActivityConcept, WorksheetInput

_MINUTES_PER_QUESTION = {"practice": 1.7, "homework": 2.0, "revision": 1.5, "assessment": 2.5}
_DIFFICULTY_FACTOR = {"foundation": 0.9, "mixed": 1.0, "higher": 1.25}
#: KS3 is the baseline; younger learners are slower, and A Level questions are longer.
_PACE = {"EYFS": 2.4, "KS1": 1.9, "KS2": 1.35, "KS3": 1.0, "KS4": 1.0, "KS5": 2.2}
_MAX_PAGES = 3
#: How far past the time-based estimate an activity's own item count may go (#385).
_ACTIVITY_STRETCH = 1.4
#: A section with a single question in it is a heading, not a section.
_MIN_PER_SECTION = 2
#: Below this the sheet is too short to end on a challenge (an A Level sheet is five long ones).
_CHALLENGE_FROM = 5


#: What each block asks the model for. The shape is the block: a multiple choice panel with no
#: options is not a multiple choice panel, whatever it is headed (#263).
_SHAPES: dict[str, str] = {
    "short-questions": "short answers, one step each, no options",
    "multiple-choice": (
        "EVERY question multiple choice: four distinct options, correctIndex, and answer equal "
        "to the correct option"
    ),
    "fill-in-the-blanks": (
        'EVERY question `type` "cloze": gaps written as ___ in the stem, the answers in '
        "`gaps` in order, and a `wordBank` offering a few more words than there are gaps"
    ),
    "picture-question": (
        "EVERY question carries a figure and cannot be answered without looking at it"
    ),
    "word-problem": "EVERY question a short story problem, one or two sentences",
    "matching": (
        'EVERY question `type` "matching": `left` is the items, `right[i]` is what `left[i]` '
        "pairs with, three to six pairs in one question rather than one question per pair"
    ),
    "table": (
        'EVERY question `type` "table": `rows` is one string per row with cells separated by '
        "| , the header row first, `_` for a cell the pupil fills in and the value given for the "
        "rest. Fill the first row in as a worked example"
    ),
    "true-false": (
        'EVERY question `type` "true_false": a statement to judge, `answer` True or False'
    ),
    "multi-select": (
        'EVERY question `type` "multi_select": four options with TWO OR MORE correct, listed '
        "in `correctIndexes`"
    ),
    "challenge": (
        "harder than the rest of the sheet: the same topic taken a step further, the kind of "
        "question a confident learner finishes feeling pleased with"
    ),
}

#: How many questions a challenge block holds. It is a stretch at the end, not a section.
_CHALLENGE_QUESTIONS = 2
#: Below this the sheet is too short to spare two.
_TWO_CHALLENGES_FROM = 10

#: What a placed block needs before it reads as a section of that kind rather than as a heading
#: with one example under it (#300).
#:
#: Sharing the time-based total between the blocks a teacher placed can come to one question
#: apiece — three panels, three questions, a mostly empty page — and a multiple choice panel
#: holding a single question is not a multiple choice section whatever it is headed. These are
#: the counts the thing a teacher placed is recognisable at; the sheet gets longer to hold them,
#: up to what the pages allow. A challenge is listed because it is the exception: a stretch at
#: the end, sized by `_CHALLENGE_QUESTIONS` and not lifted to anything.
_MIN_QUESTIONS: dict[str, int] = {
    "multiple-choice": 5,
    "short-questions": 3,
    "fill-in-the-blanks": 3,
    "matching": 2,
    "table": 2,
    "true-false": 4,
    "multi-select": 2,
    "word-problem": 2,
    "picture-question": 2,
    "challenge": 1,
}

#: Blocks that are worth one mark however old the learner is.
_ONE_MARK = frozenset({"multiple-choice", "matching"})


@dataclass(frozen=True, slots=True)
class SectionPlan:
    id: str
    title: str
    count: int
    brief: str
    marks_each: int
    #: The block this section is written for, when a school arranged the sheet (#263).
    kind: str = ""
    block_id: str = ""


@dataclass(frozen=True, slots=True)
class Plan:
    sections: tuple[SectionPlan, ...]

    @property
    def total_questions(self) -> int:
        return sum(s.count for s in self.sections)

    @property
    def total_marks(self) -> int:
        return sum(s.count * s.marks_each for s in self.sections)

    @property
    def expected_difficulty(self) -> dict[str, int] | None:
        return None


def tokens_of(request: WorksheetInput) -> KeyStageTokens:
    """The key-stage tokens for the sheet being planned."""
    return tokens_for(request.curriculum.key_stage, request.curriculum.year_group)


def item_budget(request: WorksheetInput) -> int:
    """The most items this sheet can hold: what the pages allow for this key stage.

    The ceiling for anything that asks how long a sheet should be, including an activity concept
    proposing its own length (#385). A concept wanting more than this cannot be printed.
    """
    return min(30, tokens_of(request).questions_per_page[1] * _MAX_PAGES)


def question_count(request: WorksheetInput, asked_for: int | None = None) -> int:
    """How many items the sheet holds.

    ``asked_for`` is an activity's own count (#385): the activity knows what it needs, so the
    time-based estimate becomes the fallback rather than the specification. Either way the
    answer is clamped to what this key stage's pages hold — a good idea that does not fit on
    three pages is still a sheet that runs off the end.
    """
    tokens = tokens_of(request)
    per_question = (
        _MINUTES_PER_QUESTION[request.purpose]
        * _DIFFICULTY_FACTOR[request.difficulty]
        * _PACE[tokens.key_stage]
    )
    by_time = max(3, round(request.length_minutes / per_question))
    if asked_for is None:
        return min(item_budget(request), by_time)

    # An activity may stretch the lesson, but not rewrite it. A Year 2 concept asked for 15
    # items against a 20-minute request and got a 5-page sheet: the page budget allowed it
    # (21 at KS1) so nothing pushed back. The band is what the time buys, give or take — the
    # activity decides the shape of the sheet, the teacher's twenty minutes decides its length.
    return max(
        3,
        min(item_budget(request), round(by_time * _ACTIVITY_STRETCH), asked_for),
    )


def share_out(total: int, shares: list[float]) -> list[int]:
    """Split ``total`` questions across ``shares`` exactly, largest remainder first."""
    if not shares:
        return []
    weight = sum(shares) or 1.0
    exact = [total * share / weight for share in shares]
    counts = [int(value) for value in exact]
    order = sorted(
        range(len(shares)), key=lambda i: (exact[i] - counts[i], shares[i]), reverse=True
    )
    index = 0
    while sum(counts) < total and order:
        counts[order[index % len(order)]] += 1
        index += 1
    return counts


def _marks_for(kind: str, tokens: KeyStageTokens, spec: SectionTemplate) -> int:
    """What one question in this block is worth: the key stage's own weighting for the age."""
    if kind in _ONE_MARK:
        return 1
    if kind == "challenge":
        challenge = next((s for s in tokens.section_plan if s.challenge), None)
        return challenge.marks_each if challenge else spec.marks_each
    return spec.marks_each


def wants(request: WorksheetInput, kind: str) -> bool:
    """Whether the sheet has this piece of furniture (#263).

    The request asks for it — a worked example, a challenge — and where a school has arranged
    the blocks, a teacher placed it. Arranging a sheet and leaving the worked example out of it
    is how you say you do not want one.
    """
    blocks = request.template.blocks if request.template else None
    return shows(blocks, kind)


#: What a block asks for when a teacher has switched pictures on (#324).
#:
#: The sheet has drawn figures since #53 and the generator has produced them since #232 — a
#: ``kind`` and the few numbers it needs, which the renderer turns into counters, a ten frame, a
#: clock. What was missing was any way to *ask* for one outside the Picture Question block: a word
#: problem about eight cakes printed the sentence and left the child nothing to look at.
#:
#: `images: true` on a placed block now says "every question here carries one", using the same
#: machinery. `images: false` still means the opposite, and absent still means the question
#: decides for itself.
_WITH_PICTURE = (
    " Every question also carries a figure that belongs to what it describes, so the learner can "
    "see the situation as well as read it."
)


def _brief_for(block: BlockChoice, spec: SectionTemplate) -> str:
    """What this block asks the model for: its kind's shape, plus pictures where asked."""
    brief = _SHAPES.get(block.kind, spec.brief)
    # Picture Question already demands one; saying it twice would only crowd the prompt.
    if block.images is True and block.kind != "picture-question":
        brief += _WITH_PICTURE
    return brief


def _floor_for(kind: str) -> int:
    """The fewest questions this block can hold and still look like what it is."""
    return _MIN_QUESTIONS.get(kind, _MIN_PER_SECTION)


def _lift_to_floors(counts: list[int], kinds: list[str], tokens: KeyStageTokens) -> list[int]:
    """Every block gets what its kind needs, as far as three pages of this key stage allow.

    Lifting them all can ask for more than the paper holds, so what is over comes off the longest
    section first: a sheet is better off one question shorter in its roomiest panel than with a
    panel that no longer reads as the thing a teacher placed.
    """
    lifted = [max(count, _floor_for(kind)) for count, kind in zip(counts, kinds, strict=True)]
    budget = tokens.questions_per_page[1] * _MAX_PAGES
    while sum(lifted) > budget and max(lifted, default=0) > 1:
        lifted[lifted.index(max(lifted))] -= 1
    return lifted


def _from_blocks(
    request: WorksheetInput, tokens: KeyStageTokens, total: int, placed: list[BlockChoice]
) -> Plan:
    """One section per placed block, sharing out the questions the sheet has room for (#263)."""
    body: list[SectionTemplate] = [s for s in tokens.section_plan if not s.challenge] or list(
        tokens.section_plan
    )
    # A challenge takes one or two whatever else is on the sheet; the rest share what is left, so
    # placing one does not quietly turn a third of the worksheet into stretch questions.
    stretch = _CHALLENGE_QUESTIONS if total >= _TWO_CHALLENGES_FROM else 1
    spare = max(0, total - stretch * sum(1 for block in placed if block.kind == "challenge"))
    shared = share_out(spare, [1.0 for block in placed if block.kind != "challenge"])
    counts: list[int] = []
    for block in placed:
        counts.append(stretch if block.kind == "challenge" else shared.pop(0))
    counts = _lift_to_floors(counts, [block.kind for block in placed], tokens)
    sections: list[SectionPlan] = []
    for index, (block, count) in enumerate(zip(placed, counts, strict=True)):
        if count <= 0:
            continue
        # The key stage still sets what a question is worth at this age; the block sets its shape.
        spec = body[index % len(body)]
        sections.append(
            SectionPlan(
                id=SECTION_IDS[len(sections)],
                title=block.title or BLOCKS[block.kind].label,
                count=count,
                brief=_brief_for(block, spec),
                marks_each=_marks_for(block.kind, tokens, spec),
                kind=block.kind,
                block_id=block.id,
            )
        )
    return Plan(tuple(sections))


def _from_concept(
    request: WorksheetInput, tokens: KeyStageTokens, total: int, concept: ActivityConcept
) -> Plan:
    """One activity, one run of items (#385).

    The sheet is the activity, so it is one section rather than three typed panels: the items
    belong to each other and are numbered straight through. A challenge still goes at the end
    when the key stage has one and the sheet is long enough to spare it — that is a stretch
    after the activity, not a competing section.
    """
    body = next((s for s in tokens.section_plan if not s.challenge), None)
    challenge = next((s for s in tokens.section_plan if s.challenge), None)
    use_challenge = challenge is not None and request.include.challenge and total >= _CHALLENGE_FROM
    count = total - (1 if use_challenge else 0)

    sections = [
        SectionPlan(
            SECTION_IDS[0],
            concept.title or (body.title if body else "Questions"),
            count,
            # The brief the prompt asks for comes from the activity, not the key stage heading:
            # it is what the pupil is doing, which is the whole point of planning one.
            concept.premise,
            body.marks_each if body else 1,
        )
    ]
    if use_challenge and challenge is not None:
        sections.append(
            SectionPlan(SECTION_IDS[1], challenge.title, 1, challenge.brief, challenge.marks_each)
        )
    return Plan(tuple(sections))


def make_plan(request: WorksheetInput, concept: ActivityConcept | None = None) -> Plan:
    """The sections of the sheet: the blocks a school placed, else the activity, else the
    key stage's own headings."""
    tokens = tokens_of(request)
    total = question_count(request, concept.item_count if concept else None)

    placed = request.template.question_blocks() if request.template else []
    if placed:
        # A sheet is at most twelve panels; past that the share-out leaves empty ones anyway.
        # A teacher who arranged the sheet gets the arrangement, concept or no concept (#263).
        return _from_blocks(request, tokens, total, placed[: len(SECTION_IDS)])

    if concept is not None:
        return _from_concept(request, tokens, total, concept)

    body: list[SectionTemplate] = [s for s in tokens.section_plan if not s.challenge]
    challenge = next((s for s in tokens.section_plan if s.challenge), None)

    use_challenge = challenge is not None and request.include.challenge and total >= _CHALLENGE_FROM
    remaining = total - (1 if use_challenge else 0)

    # As many sections as the sheet can fill properly, in the order the key stage lists them.
    wanted = max(1, min(len(body), remaining // _MIN_PER_SECTION))
    chosen = body[:wanted]
    counts = share_out(remaining, [s.share for s in chosen])

    sections = [
        SectionPlan(SECTION_IDS[index], spec.title, count, spec.brief, spec.marks_each)
        for index, (spec, count) in enumerate(zip(chosen, counts, strict=True))
        if count > 0
    ]
    if use_challenge and challenge is not None:
        sections.append(
            SectionPlan(
                SECTION_IDS[len(sections)],
                challenge.title,
                1,
                challenge.brief,
                challenge.marks_each,
            )
        )
    return Plan(tuple(sections))


def expected_difficulty(request: WorksheetInput, total: int) -> dict[str, int] | None:
    if request.difficulty == "mixed":
        half = total // 2
        return {"foundation": total - half, "higher": half}
    return {request.difficulty: total}


__all__ = [
    "Plan",
    "SectionPlan",
    "expected_difficulty",
    "item_budget",
    "make_plan",
    "question_count",
    "share_out",
    "tokens_of",
    "wants",
]
