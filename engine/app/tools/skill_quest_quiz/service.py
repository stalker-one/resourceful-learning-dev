"""``skill-quest-quiz``: one model call for a batch of multiple-choice questions on a topic.

Stateless by design. ``test-me`` keeps its pool in PostgreSQL because it samples across a
learner's weak topics and needs the hub mirror to know what those are. A Skill Quest quiz is one
topic from the admin Content Manager, so the pool belongs next to that curriculum — in Mongo, on
the server — and this tool only has to turn a curriculum position into questions worth asking.

What it will not return: a question whose options are not four distinct plausible choices, whose
`correctIndex` does not point at its own `answer`, whose maths does not check out, that has no
explanation, or that asks the learner to look at a picture nobody drew (#911). A quiz is marked
automatically and the learner never gets to argue, so a wrong answer key is worse than a missing
question — and a question about eight stars that shows none is worse than both.
"""

from __future__ import annotations

import logging
import random

from app.core.errors import EngineError
from app.core.llm import CallOptions, LlmService, Message
from app.core.pipeline import Finding, Item
from app.core.validators import (
    maths_answers,
    mcq_options,
    near_duplicates,
    reading_age,
    safety,
)
from app.tools.skill_quest_quiz import prompts
from app.tools.skill_quest_quiz.schemas import (
    OPTIONS_PER_QUESTION,
    QuestionSet,
    QuizBatch,
    QuizInput,
    QuizQuestion,
)
from app.tools.skill_quest_quiz.visuals import (
    check_counting,
    check_groups,
    check_option_counts,
    check_simple,
    demands_visual,
)

log = logging.getLogger(__name__)

KEY = "skill-quest-quiz"
VERSION = "0.1.0"
PROMPT_VERSION = f"{prompts.NAME}@{prompts.VERSION}"


class QuizEmptyBatchError(EngineError):
    """Everything the model wrote was rejected. The server shows a quiz that is not ready."""

    status_code = 422
    code = "SKILL_QUEST_QUIZ_EMPTY_BATCH"


def items_of(questions: list[QuizQuestion]) -> list[Item]:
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


def _finding(question: QuizQuestion, code: str, message: str) -> Finding:
    return Finding(
        severity="blocking",
        code=code,
        message=message,
        item_ref=question.id,
        validator=KEY,
    )


def _shape(question: QuizQuestion) -> list[Finding]:
    """What makes this question markable: four real choices and a key that points at one."""
    findings: list[Finding] = []
    options = [o.strip() for o in (question.options or []) if o and o.strip()]
    if len(options) != OPTIONS_PER_QUESTION:
        findings.append(
            _finding(
                question,
                "WRONG_OPTION_COUNT",
                f"a quiz question needs exactly {OPTIONS_PER_QUESTION} options",
            )
        )
    if len({o.casefold() for o in options}) != len(options):
        findings.append(_finding(question, "DUPLICATE_OPTIONS", "two options say the same thing"))

    index = question.correct_index
    if index is None or not 0 <= index < len(options):
        findings.append(
            _finding(question, "MISSING_CORRECT_INDEX", "correctIndex must point at an option")
        )
    elif question.answer.strip().casefold() != options[index].casefold():
        # The two ways of saying which option is right disagree, so neither can be trusted.
        findings.append(
            _finding(question, "ANSWER_MISMATCH", "answer is not the option correctIndex names")
        )

    if not question.explanation.strip():
        findings.append(
            _finding(question, "MISSING_EXPLANATION", "every question needs a one-line explanation")
        )
    return findings


def _visual(question: QuizQuestion) -> list[Finding]:
    """A question that promises a picture must ship one, and the picture must give the answer.

    The order is the point. First: is anything drawn at all? A stem that says "can you see" with
    nothing to see is the whole of #911 — three of them reached a live quiz and a child was asked
    to count stars that were never rendered. Then: does the drawing agree with the answer key? We
    hold the count, so we can work the answer out ourselves and refuse to take the model's word.
    """
    options = [o.strip() for o in (question.options or []) if o and o.strip()]
    index = question.correct_index
    correct = options[index] if index is not None and 0 <= index < len(options) else ""

    findings: list[Finding] = []
    if question.option_counts:
        findings += check_option_counts(
            question.id, question.stem, question.option_counts, options, index
        )
    elif question.visual is None:
        if demands_visual(question.stem):
            findings.append(
                _finding(
                    question,
                    "MISSING_VISUAL",
                    "the question asks the learner to look at something that was never drawn",
                )
            )
    elif question.visual.render_type == "counting_objects":
        findings += check_counting(question.id, question.visual, correct)
    elif question.visual.render_type == "compare_groups":
        findings += check_groups(question.id, question.stem, question.visual, correct)
    else:
        findings += check_simple(question.id, question.visual)
    return findings


def validate(questions: list[QuizQuestion], *, key_stage: str, is_maths: bool) -> list[Finding]:
    """The deterministic checks a question must pass before a learner is marked against it."""
    items = items_of(questions)
    findings: list[Finding] = []
    findings += mcq_options(items, min_options=OPTIONS_PER_QUESTION)
    findings += near_duplicates(items)
    findings += reading_age(items, key_stage)
    findings += safety(items)
    maths = maths_answers(items)
    # Wrong arithmetic is an opinion in English and a wrong answer key in maths.
    findings += (
        [f.model_copy(update={"severity": "blocking"}) for f in maths] if is_maths else maths
    )
    for question in questions:
        findings += _shape(question)
        findings += _visual(question)
    return findings


def keep_valid(questions: list[QuizQuestion], findings: list[Finding]) -> list[QuizQuestion]:
    """Drops only what failed. A batch is a bag of questions, so one bad apple is not a retry."""
    blocked = {f.item_ref for f in findings if f.is_blocking and f.item_ref}
    return [q for q in questions if q.id not in blocked]


async def build_batch(llm: LlmService, request: QuizInput) -> QuizBatch:
    """One call, `count` questions asked for, however many survived returned."""
    labels = request.labels
    prompt = prompts.quiz_prompt(
        count=request.count,
        topic=labels.topic,
        unit=labels.unit,
        subject=labels.subject,
        key_stage=labels.key_stage,
        year_group=labels.year_group,
        band=request.difficulty,
        avoid=request.avoid,
    )
    result = await llm.generate_structured(
        QuestionSet,
        [Message("system", prompts.SYSTEM), Message("user", prompt)],
        tool=KEY,
        options=CallOptions(temperature=0.7, tags={"prompt": PROMPT_VERSION}),
    )

    questions = result.value.questions
    for index, question in enumerate(questions):
        # Ids must be unique across batches so the server's pool can hold several; the model
        # always numbers from q1.
        question.id = f"sq-{random.randint(100000, 999999)}-{index}"  # noqa: S311

    findings = validate(
        questions,
        key_stage=labels.key_stage,
        is_maths="math" in labels.subject.casefold(),
    )
    kept = keep_valid(questions, findings)
    if not kept:
        log.warning(
            "every generated quiz question was rejected",
            extra={"topic": labels.topic, "codes": [f.code for f in findings]},
        )
        raise QuizEmptyBatchError("No question passed the checks for this topic")

    return QuizBatch(
        questions=kept,
        requested=request.count,
        kept=len(kept),
        model=result.model,
        prompt_version=PROMPT_VERSION,
    )


__all__ = [
    "KEY",
    "PROMPT_VERSION",
    "VERSION",
    "QuizEmptyBatchError",
    "build_batch",
    "items_of",
    "keep_valid",
    "validate",
]
