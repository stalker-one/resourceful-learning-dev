"""Validation for a worksheet draft: the shared validators over the questions, plus the rules
that are this tool's own (section plan, topic scope, verified maths only).

Policy for maths worksheets: a question whose answer is numeric or algebraic must carry an
``expression`` the verifier can evaluate, and an unverifiable expression is **blocking** — the
repair round regenerates the question. That is how "no unverified maths reaches the output".
"""

from __future__ import annotations

import re
from collections.abc import Callable, Sequence
from typing import Any

from app.core.llm import LlmService
from app.core.pipeline import Finding, Item
from app.core.render.svg import sanitise
from app.core.validators import (
    critic,
    difficulty_distribution,
    marks_total,
    maths_answers,
    mcq_options,
    near_duplicates,
    reading_age,
    safety,
)
from app.core.validators.figure_reading import (
    clock_from_svg,
    clock_from_text,
    clocks_agree,
)
from app.tools.worksheet_builder.context import WorksheetContext
from app.tools.worksheet_builder.plan import Plan, expected_difficulty, make_plan, wants
from app.tools.worksheet_builder.schemas import ActivityConcept, WorksheetDraft, WorksheetInput

CHECKS = [
    "schema",
    "shows_what_it_asks",
    "question_shape",
    "plan",
    "alignment",
    "maths",
    "mcq",
    "duplicates",
    "distribution",
    "marks",
    "reading_age",
    "safety",
    "critic",
]

# A single number (optionally money / unit) or an assignment: the kinds of answer the verifier
# can check. Lists ("2,005,000, 2,050,000, ...") and prose are left to the critic.
_NUMERIC_ANSWER = re.compile(
    r"^\s*(?:[a-z]\s*=|[£$€]?\s*[-+]?\d[\d,]*(?:\.\d+)?(?:\s*/\s*\d+)?\s*[a-z°%²³/]*\s*$)",
    re.I,
)


def _marks_of(question: Any) -> dict[str, Any]:
    """What tells this question apart from one worded the same.

    The figure belongs here: at KS1 the picture *is* the question, so three "What fraction is
    shaded?" over three different shapes are three questions, not one repeated (#253).
    """
    out: dict[str, Any] = {}
    if question.expression:
        out["expression"] = question.expression
    if question.figure is not None:
        figure = question.figure
        out["figure"] = (
            figure.model_dump(exclude_none=True) if hasattr(figure, "model_dump") else figure
        )
    # The parts a question type is made of (#398). They travel here because a shared `Item`
    # has no field for them, and the checks that read them run on `Item`.
    for field in ("gaps", "word_bank", "rows", "left", "right", "correct_indexes"):
        value = getattr(question, field, None)
        if value:
            out[field] = list(value)
    return out


def items_of(draft: WorksheetDraft) -> list[Item]:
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
            extra=_marks_of(q),
        )
        for q in draft.questions
    ]


#: What a block promises the learner. A panel headed *Multiple Choice* whose questions have no
#: options is not a multiple choice panel, and a teacher who placed one did not get one (#263).
#: Only the blocks whose shape is checkable are here; a short question is simply a question.
_SHAPES: dict[str, tuple[Callable[[Any], bool], str]] = {
    "multiple-choice": (
        lambda q: len(q.options or []) >= 2 and q.correct_index is not None,
        "is in a multiple choice block and needs four options with a correctIndex",
    ),
    "fill-in-the-blanks": (
        lambda q: any(marker in (q.stem or "") for marker in ("___", "__", "\u25a1", "……")),
        "is in a fill in the blanks block and needs a gap written as ___ in the stem",
    ),
    "picture-question": (
        lambda q: q.figure is not None,
        "is in a picture question block and needs a figure to look at",
    ),
}


def _wrong_shape(draft: WorksheetDraft, plan: Plan) -> list[Finding]:
    """Questions that are not the shape their block asked for (#263).

    Blocking rather than advisory: the block *is* the shape, so a sheet that ignored it is not
    the sheet the teacher laid out. Flagged per question, so the repair round rewrites those and
    leaves everything that was already right alone.
    """
    kinds = {section.id: section.kind for section in plan.sections if section.kind}
    findings: list[Finding] = []
    for section in draft.sections:
        check = _SHAPES.get(kinds.get(section.id, ""))
        if check is None:
            continue
        holds, why = check
        for question in section.questions:
            if not holds(question):
                findings.append(
                    Finding(
                        severity="blocking",
                        code="BLOCK_SHAPE",
                        message=f"question {question.id} {why}",
                        validator="plan",
                        item_ref=question.id,
                    )
                )
    return findings



def _labels_that_fall_off_the_drawing(draft: WorksheetDraft) -> list[Finding]:
    """A side label anchored outside its own viewBox is clipped by the sheet (#1120).

    The model writes the SVG itself, and a perimeter question is where it runs out of room: a
    Year 4 sheet shipped a six-sided shape whose "8 cm" was sliced in half at the right edge. The
    question was perfectly well specified — 10 + 8 + 6 + 3 + 4 + 5 = 36 — and unanswerable as
    printed, because one of the six numbers was not there.

    Blocking, so the repair step redraws it. A picture a pupil cannot read the numbers off is the
    same as no picture, and this one is cheap to spot: the anchor is either inside the box or it
    is not.
    """
    findings: list[Finding] = []
    for question in draft.questions:
        figure = getattr(question, "figure", None)
        if figure is None:
            continue
        svg = getattr(figure, "svg", None)
        clean = sanitise(svg if isinstance(svg, str) else None)
        if clean is None or not clean.clipped_labels:
            continue
        lost = ", ".join(repr(text) for text in clean.clipped_labels[:4])
        findings.append(
            Finding(
                severity="blocking",
                code="FIGURE_LABEL_CLIPPED",
                message=f"{lost} sits outside the drawing's viewBox and prints cut off",
                item_ref=question.id,
                suggestion=(
                    "move the label inside the viewBox, or widen the viewBox to make room for it"
                ),
                validator="figure",
            )
        )
    return findings



def _clocks_that_disagree_with_the_answer(draft: WorksheetDraft) -> list[Finding]:
    """A drawn clock has to show the time the sheet says it shows (#1128).

    The model draws the figure and writes the answer separately, and nothing made the two agree.
    A Year 2 time sheet shipped with *"Which clock shows half past 7?"* over four option clocks
    that **all** read 3:30, and a key naming one of them — a question with no right answer, and a
    teacher marking against it.

    Two shapes, because a clock question comes in two:

    - one face beside the stem, and an answer that states a time: the face must show it
    - a face per option, and a stem that states the time: the option the key picks must show it,
      and the others must not, or the question has more than one right answer

    Blocking, so the repair step redraws. A clock that contradicts its own answer is worse than
    no clock: a child who reads it correctly is marked wrong.
    """
    findings: list[Finding] = []
    for question in draft.questions:
        ref = question.id
        option_svgs = [s for s in (getattr(question, "option_figures", None) or []) if s]

        if option_svgs:
            wanted = clock_from_text(question.stem)
            if wanted is None:
                continue
            faces = [clock_from_svg(svg) for svg in option_svgs]
            if not any(face is not None for face in faces):
                continue
            matching = [i for i, face in enumerate(faces) if face and clocks_agree(face, wanted)]
            index = question.correct_index
            if not matching:
                shown = ", ".join(str(f) for f in faces if f) or "nothing readable"
                findings.append(
                    Finding(
                        severity="blocking",
                        code="FIGURE_CONTRADICTS_ANSWER",
                        message=(
                            f"the stem asks for {wanted} but no option clock shows it "
                            f"(drawn: {shown})"
                        ),
                        item_ref=ref,
                        suggestion=f"draw the correct option at {wanted}",
                        validator="figure",
                    )
                )
            elif len(matching) > 1:
                findings.append(
                    Finding(
                        severity="blocking",
                        code="FIGURE_CONTRADICTS_ANSWER",
                        message=f"{len(matching)} option clocks all show {wanted}",
                        item_ref=ref,
                        suggestion="give the wrong options different times",
                        validator="figure",
                    )
                )
            elif index is not None and index not in matching:
                findings.append(
                    Finding(
                        severity="blocking",
                        code="FIGURE_CONTRADICTS_ANSWER",
                        message=(
                            f"the key picks option {index} but option {matching[0]} is the one "
                            f"showing {wanted}"
                        ),
                        item_ref=ref,
                        suggestion=f"set correctIndex to {matching[0]}",
                        validator="figure",
                    )
                )
            continue

        figure = getattr(question, "figure", None)
        svg = getattr(figure, "svg", None) if figure is not None else None
        drawn = clock_from_svg(svg if isinstance(svg, str) else None)
        if drawn is None:
            continue
        """
        The answer first, then the stem.

        "What time does this clock show?" puts the time in the answer; "What time will it be in
        1 hour?" puts a *different* time there, and the face shows the time before. Only an
        answer that states a time is compared, and a stem is read only when the answer does not
        — which keeps "in 1 hour" questions out of this entirely.
        """
        stated = clock_from_text(question.answer)
        if stated is None:
            continue
        if not clocks_agree(drawn, stated):
            findings.append(
                Finding(
                    severity="blocking",
                    code="FIGURE_CONTRADICTS_ANSWER",
                    message=f"the clock shows {drawn} but the answer says {stated}",
                    item_ref=ref,
                    suggestion=f"draw the hands at {stated}, or correct the answer",
                    validator="figure",
                )
            )
    return findings


def structural(
    draft: WorksheetDraft,
    request: WorksheetInput,
    context: WorksheetContext,
    concept: ActivityConcept | None = None,
) -> list[Finding]:
    """The deterministic checks (everything but the critic).

    The plan has to be the one the draft was asked for, so the chosen activity comes in here
    too (#385). Checking a one-activity draft against the key stage's five headings fails every
    sheet on the section plan, and the repair round then rebuilds it as those five headings —
    the activity quietly undone by its own validator.
    """
    plan = make_plan(request, concept)
    items = items_of(draft)
    findings: list[Finding] = []

    # Plan: section ids and counts, question ids unique.
    got = {s.id: len(s.questions) for s in draft.sections}
    for section in plan.sections:
        if got.get(section.id) != section.count:
            findings.append(
                Finding(
                    severity="blocking",
                    code="PLAN_SECTION_COUNT",
                    message=f"section {section.id} should have {section.count} question(s), "
                    f"has {got.get(section.id, 0)}",
                    validator="plan",
                )
            )
    planned = {s.id for s in plan.sections}
    for extra in [s.id for s in draft.sections if s.id not in planned]:
        findings.append(
            Finding(
                severity="blocking",
                code="PLAN_EXTRA_SECTION",
                message=f"section {extra} is not in the plan ({', '.join(sorted(planned))})",
                validator="plan",
            )
        )
    ids = [q.id for q in draft.questions]
    if len(set(ids)) != len(ids):
        findings.append(
            Finding(
                severity="blocking",
                code="DUPLICATE_ID",
                message="question ids repeat",
                validator="plan",
            )
        )
    findings.extend(_wrong_shape(draft, plan))
    if (
        request.include.worked_example
        and wants(request, "worked-example")
        and (draft.worked_example is None)
    ):
        findings.append(
            Finding(
                severity="blocking",
                code="MISSING_WORKED_EXAMPLE",
                message="a worked example was requested",
                validator="plan",
            )
        )
    if (
        request.include.challenge
        and wants(request, "challenge")
        and not draft.footer.challenge_yourself.strip()
    ):
        findings.append(
            Finding(
                severity="advisory",
                code="MISSING_CHALLENGE_LINE",
                message="footer.challengeYourself is empty",
                validator="plan",
            )
        )

    # Alignment: every question points at the requested topic.
    for q in draft.questions:
        if q.topic_ref not in (None, context.topic_id):
            findings.append(
                Finding(
                    severity="blocking",
                    code="OFF_TOPIC",
                    message=f"topicRef {q.topic_ref} is not the requested topic {context.topic_id}",
                    item_ref=q.id,
                    validator="alignment",
                )
            )

    # Maths: verify what can be verified, refuse what cannot. MCQs are checked by their options.
    if context.is_maths:
        for q in draft.questions:
            if q.type == "mcq":
                continue
            if q.expression is None and _NUMERIC_ANSWER.match(q.answer or ""):
                findings.append(
                    Finding(
                        severity="blocking",
                        code="MATHS_NO_EXPRESSION",
                        message="numeric answer without an expression to verify it",
                        item_ref=q.id,
                        suggestion="add `expression` (e.g. 3/4*24 or x^2-5x+6=0)",
                        validator="maths",
                    )
                )
        for f in maths_answers(items):
            # "Refuse what cannot be verified" means an expression that will not parse, not an
            # answer this verifier has no opinion about. A vector or a coordinate pair is the
            # second: promoting it to blocking made every GCSE vectors sheet unproducible,
            # because no repair can turn a vector into a scalar. The critic still reads it.
            if f.code == "MATHS_NOT_SCALAR":
                findings.append(f)
            else:
                findings.append(f.model_copy(update={"severity": "blocking"}))
    else:
        findings += maths_answers(items)

    findings += _labels_that_fall_off_the_drawing(draft)
    findings += _clocks_that_disagree_with_the_answer(draft)
    findings += mcq_options(items)
    findings += near_duplicates(items)
    findings += difficulty_distribution(items, expected_difficulty(request, plan.total_questions))
    findings += marks_total(items, plan.total_marks)
    # The sheet must only ask about what it prints, and each question type must carry its
    # own parts (#398). Both are blocking: a question pointing at a diagram that is not
    # there cannot be answered, however well the pupil knows the topic.
    findings += shows_what_it_asks(items)
    findings += question_shape(items)
    findings += reading_age(items, context.key_stage)
    findings += safety(items)
    for f in findings:
        if f.validator is None:
            f.validator = "worksheet"
    return findings


async def validate(
    draft: WorksheetDraft,
    request: WorksheetInput,
    context: WorksheetContext,
    llm: LlmService | None,
    *,
    use_critic: bool = True,
    concept: ActivityConcept | None = None,
) -> list[Finding]:
    findings = structural(draft, request, context, concept)
    if use_critic and llm is not None and not any(f.is_blocking for f in findings):
        # The critic costs a call; only spend it on a draft that already passes the cheap checks.
        findings += await critic(
            llm,
            items_of(draft),
            tool="worksheet-builder",
            topic=f"{context.subject_name}: {context.unit_name} / {context.topic_name}",
            key_stage=context.key_stage,
            year_group=context.year_group,
        )
    return findings


__all__ = ["CHECKS", "items_of", "structural", "validate"]


# --- a question may only ask about what it shows (#398) -----------------------------------------

#: Words a stem uses when it is pointing at something the sheet must actually print.
_POINTS_AT_SOMETHING = (
    "the diagram",
    "diagram below",
    "diagram shown",
    "the table below",
    "table below",
    "shown below",
    "the picture",
    "the shape shown",
    "look at the",
    "the graph",
    "the chart",
    "word bank",
    "using the words",
)


def _ref(item: Any) -> str | None:
    """The id of a question, whether it arrived as a draft question or a pipeline `Item`."""
    return getattr(item, "ref", None) or getattr(item, "id", None)


def _part(item: Any, name: str) -> Any:
    """A question's part, wherever it lives: on the `Item` or in its `extra`."""
    value = getattr(item, name, None)
    if value:
        return value
    extra = getattr(item, "extra", None)
    return extra.get(name) if isinstance(extra, dict) else None


def _has_a_gap(row: Any) -> bool:
    """Is there a cell in this row for the pupil to fill in?

    Compared on the stripped cell. This used to ask whether the exact string "_" was one of the
    cells, which is true of `(3,2)|_` and false of `(3,2) | _` — so a model writing the table
    the readable way had its work rejected, and no amount of repair helped, because the repair
    kept writing it the readable way too. It is what failed every GCSE vectors sheet after the
    crash above it was fixed.

    A run of underscores counts as one gap: `___` is the same instruction as `_`, written
    wider to leave room to write in.
    """
    for cell in str(row).split("|"):
        stripped = cell.strip()
        if stripped and set(stripped) == {"_"}:
            return True
    return False


def _has_something_to_look_at(item: Any) -> bool:
    """Does this question actually carry the thing its stem points at?"""
    return any(_part(item, name) for name in ("figure", "rows", "word_bank", "left", "options"))


def shows_what_it_asks(items: Sequence[Any]) -> list[Finding]:
    """A stem may not reference a diagram, table or word bank the question does not have.

    This is the defect a teacher laughs at: "Look at each diagram showing particles" printed
    beside nothing, or "match the fractions" with no second column. The sheet claims something
    it never shows, and the pupil cannot answer it however well they know the topic.
    """
    findings: list[Finding] = []
    for question in items:
        stem = (getattr(question, "stem", "") or "").lower()
        pointer = next((p for p in _POINTS_AT_SOMETHING if p in stem), None)
        if pointer and not _has_something_to_look_at(question):
            findings.append(
                Finding(
                    severity="blocking",
                    code="NOTHING_TO_LOOK_AT",
                    message=(
                        f"the stem says {pointer!r} but the question carries no figure, table "
                        "or word bank"
                    ),
                    item_ref=_ref(question),
                    suggestion="attach what the question points at, or rewrite the stem",
                    validator="plan",
                )
            )
    return findings


def question_shape(items: Sequence[Any]) -> list[Finding]:
    """Each question type needs its own parts, or it prints as an empty promise."""
    findings: list[Finding] = []

    def fault(question: Any, code: str, message: str, fix: str) -> None:
        findings.append(
            Finding(
                severity="blocking",
                code=code,
                message=message,
                item_ref=_ref(question),
                suggestion=fix,
                validator="plan",
            )
        )

    for question in items:
        kind = getattr(question, "kind", None) or getattr(question, "type", "short")
        if kind == "cloze":
            gaps = _part(question, "gaps") or []
            written = (getattr(question, "stem", "") or "").count("___")
            if not gaps:
                fault(question, "CLOZE_NO_GAPS", "a cloze question with no gaps", "add gaps")
            elif written != len(gaps):
                fault(
                    question,
                    "CLOZE_GAP_MISMATCH",
                    f"the stem has {written} ___ gaps but {len(gaps)} answers",
                    "write one ___ in the stem for each entry in gaps",
                )
        elif kind == "table":
            rows = _part(question, "rows") or []
            if len(rows) < 2:
                fault(question, "TABLE_TOO_SMALL", "a table with no rows to fill in", "add rows")
            else:
                widths = {len(str(row).split("|")) for row in rows}
                if len(widths) > 1:
                    fault(
                        question,
                        "TABLE_RAGGED",
                        f"table rows have different numbers of cells ({sorted(widths)})",
                        "give every row the same number of | separated cells",
                    )
                elif not any(_has_a_gap(row) for row in rows[1:]):
                    fault(
                        question,
                        "TABLE_NOTHING_TO_DO",
                        "every cell in the table is filled in already",
                        "write _ in the cells the pupil completes",
                    )
        elif kind == "matching":
            left = _part(question, "left") or []
            right = _part(question, "right") or []
            if len(left) < 2 or len(left) != len(right):
                fault(
                    question,
                    "MATCHING_UNPAIRED",
                    f"matching needs equal columns, got {len(left)} and {len(right)}",
                    "give one entry in right for each entry in left, in matched order",
                )
        elif kind == "multi_select":
            options = _part(question, "options") or []
            correct = _part(question, "correct_indexes") or []
            if len(correct) < 2:
                fault(
                    question,
                    "MULTI_SELECT_SINGLE",
                    "a tick-two question with fewer than two correct options",
                    "use mcq for one answer, or mark two or more correctIndexes",
                )
            elif any(index >= len(options) or index < 0 for index in correct):
                fault(
                    question,
                    "MULTI_SELECT_RANGE",
                    "correctIndexes points outside options",
                    "index options from zero",
                )
    return findings
