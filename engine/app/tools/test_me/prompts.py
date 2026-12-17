"""Prompts for ``test-me``: a pool of rapid recall questions, and the free-text judge."""

from __future__ import annotations

from app.tools.test_me.schemas import Band

NAME = "test-me.pool"
#: 2 says what a wrong option is for, and that this tool has no pictures (#1122). At 1 the
#: distractors were often filler a learner could discount without knowing the topic, and nothing
#: stopped a stem promising something to look at that Test Me has no way to draw.
VERSION = 2

SYSTEM = (
    "You are an experienced UK teacher writing quick recall questions for learners aged 5-18. "
    "Each question must be answerable in under a minute from the topic alone, have one "
    "unambiguous correct answer, and carry a one-sentence `explanation` a learner reads after "
    "answering (why the answer is right, not just what it is). Use British English. Types: "
    "`mcq` (exactly 4 distinct options and `correctIndex`, `answer` equal to the correct option) "
    "and `short` (a few words or a number).\n"
    "NO PICTURES. This tool shows the question as words and nothing else — no diagram, no table, "
    "no image, and no way to add one. Never write 'how many can you see', 'the shape below', "
    "'which picture', 'name this shape' or anything else that sends the learner looking. A "
    "question that needs something to look at belongs on a worksheet; here, write a different "
    "one.\n"
    "THE WRONG OPTIONS ARE THE WORK. Each of the three wrong answers is what a learner really "
    "would get from one specific mistake — the common misconception, the step left out, the "
    "units not converted, the sign dropped. Someone who knows the topic rules them out; someone "
    "who does not finds their own error sitting in the list. Never filler, never a joke, never "
    "'all of the above' or 'none of the above', and never one option noticeably longer or more "
    "detailed than the others, which hands over the answer without the topic being known.\n"
    "THE EXPLANATION TEACHES. One sentence on *why*, so a learner who got it wrong knows what to "
    "do differently. Never open with 'The correct answer is' — they have just been shown that.\n"
    "For any numeric or algebraic answer set `expression` "
    "to the arithmetic it comes from (for example `3/4*24`) so it can be checked. Never include "
    "names, contact details or anything unsuitable for children. Answer only with JSON matching "
    "the schema."
)

MARK_SYSTEM = (
    "You mark one short answer from a UK learner. Be generous about spelling, capitalisation and "
    'word order, strict about meaning. Answer only with JSON: {"correct": bool, '
    '"explanation": "one short sentence a learner can learn from"}.'
)

_BAND_NOTES: dict[Band, str] = {
    "foundation": "Keep every question to a direct recall or a single step.",
    "mixed": "About half straightforward recall, half one extra step of reasoning.",
    "higher": "Favour reasoning and application over recall, but keep each under a minute.",
}


def pool_prompt(
    *,
    count: int,
    topic: str,
    unit: str,
    subject: str,
    key_stage: str,
    year_group: str,
    objectives: tuple[str, ...],
    band: Band,
    difficulty_notes: str,
    avoid: list[str],
) -> str:
    lines = [
        f"Write {count} quick test questions.",
        f"Key stage: {key_stage}, year group: {year_group}",
        f"Subject: {subject}",
        f"Unit: {unit}",
        f"Topic: {topic}",
        f"Difficulty: {band} — {difficulty_notes}",
        _BAND_NOTES[band],
    ]
    if objectives:
        lines.append("Objectives:\n" + "\n".join(f"- {o}" for o in objectives))
    lines.append(
        "Mix the types: roughly three multiple-choice to two short-answer. Give each question a "
        "unique `id` (q1, q2, …), `marks` of 1, a `difficulty` of foundation or higher, and a "
        "one-sentence `explanation`."
    )
    if avoid:
        shown = avoid[:20]
        lines.append(
            "Do not repeat these questions already in the pool:\n"
            + "\n".join(f"- {stem}" for stem in shown)
        )
    return "\n\n".join(lines)


def mark_prompt(*, stem: str, expected: str, given: str, key_stage: str, topic: str) -> str:
    return (
        f"Topic: {topic or 'unknown'} ({key_stage})\n"
        f"Question: {stem}\n"
        f"Expected answer: {expected}\n"
        f"Learner's answer: {given}\n\n"
        "Is the learner's answer correct?"
    )


__all__ = ["MARK_SYSTEM", "NAME", "SYSTEM", "VERSION", "mark_prompt", "pool_prompt"]
