"""Prompts for ``skill-quest-quiz``: a multiple-choice quiz for one Skill Quest topic."""

from __future__ import annotations

from app.tools.skill_quest_quiz.schemas import OPTIONS_PER_QUESTION, Band

NAME = "skill-quest-quiz.topic"
#: 2 adds the visual contract (#911). The server keys its question pool on this string, so the
#: bump is also what retires the pools full of questions that promised a picture and had none.
#: 3 adds the eight new picture kinds and the deictic check (#954).
VERSION = 3

SYSTEM = (
    "You are an experienced UK teacher writing an end-of-topic quiz for learners aged 5-18. "
    f"Every question is multiple choice with exactly {OPTIONS_PER_QUESTION} distinct options and "
    "one unambiguous correct answer: set `correctIndex` to its position and `answer` to the text "
    "of that option. The wrong options must be plausible — a mistake a learner on this topic "
    "really makes, not a joke and not obviously absurd — and must not be near-duplicates of each "
    "other or of the right answer. Each question carries a one-sentence `explanation` the learner "
    "reads after answering, saying why the answer is right rather than only what it is. For any "
    "numeric or algebraic answer set `expression` to the arithmetic it comes from (for example "
    "`3/4*24`) so it can be checked. Use British English and the vocabulary of the key stage. "
    "Never include names, contact details, or anything unsuitable for children. Answer only with "
    "JSON matching the schema."
)

#: The visual half of the contract (#911).
#:
#: The rule that matters is the first one, and it is a rule about honesty rather than about
#: drawing: if the question tells the learner to look at something, the something has to exist.
#: Everything else follows from giving the numbers rather than a picture — the browser draws from
#: `visual`, so the quantity is exact by construction and can be checked against the answer key.
VISUAL_RULES = (
    "Some questions ask the learner to look at something: to count objects, to compare two "
    "groups, to read a number line, to see a fraction. Those questions are unanswerable unless "
    "the picture is there, so:\n"
    "1. If the stem asks the learner to see, count, compare or pick out something, you MUST fill "
    "in `visual` (or `optionCounts`). If you cannot, rewrite the question so it is fully "
    "answerable from the words alone — never ship a question that refers to a picture that does "
    "not exist.\n"
    "2. Give the numbers, never artwork. The browser draws exactly what you say, so an exact "
    "quantity is never left to an image. The kinds you can ask for, and what each one needs:\n"
    "- `counting_objects` — `object`, `count`, `columns`. Things to tally.\n"
    "- `compare_groups` — `groupLabels` and `groupCounts`. Two to four groups side by side.\n"
    "- `array` — `rows`, `columns`. What '3 lots of 4' looks like before it is a sum.\n"
    "- `place_value` — `tens`, `ones`. The tens rods and ones cubes on a Key Stage 1 table.\n"
    "- `number_line` — `lineFrom`, `lineTo`, `lineStart`, `lineStep`, `lineOperator`.\n"
    "- `fraction_bar` — `parts`, `shaded`, and `of` for a quantity.\n"
    "- `fraction_shape` — `parts`, `shaded`; a circle unless you set `shapes` to ['rectangle'].\n"
    "- `shapes` — one to four of circle, square, rectangle, triangle, pentagon, hexagon, octagon, "
    "oval, rhombus, cube, cuboid, cone, cylinder, sphere, pyramid, with optional `shapeLabels`.\n"
    "- `clock` — `hour` (0-12) and `minute`. An analogue face to read.\n"
    "- `angle` — `degrees`. Two arms and the arc between them, to judge by eye.\n"
    "- `bar_chart` — `groupLabels` and `groupCounts`. Data to read off.\n"
    "A question about a shape, a time, an angle, a fraction or a chart should almost always "
    "carry one: 'which shape has a flat base and a pointed top?' is far better with the shapes "
    "drawn, and 'what time is this?' needs the face.\n"
    "3. Work the answer out from the picture and check it. For `counting_objects` the correct "
    "option is the count written as a bare numeral ('8', not 'eight stars'). For "
    "`compare_groups` the options are the group labels exactly as `groupLabels` spells them, and "
    "the stem must say plainly whether it wants more or fewer.\n"
    "4. For 'which picture shows …' questions, leave `visual` empty and set `optionCounts`: one "
    "count per option, in the same order, all different, with the stem naming the number to look "
    "for. One picture above four numbers would show the learner the answer.\n"
    "5. Nothing decorative. Every object drawn is an object to be counted, and no ticks, "
    "highlights or labels give the answer away.\n"
    "6. Leave `visual` empty for a question that is complete in words. Most are, and an "
    "unnecessary picture is clutter."
)

_BAND_NOTES: dict[Band, str] = {
    "foundation": "Keep every question to a direct recall or a single step.",
    "mixed": "About half straightforward recall, half one extra step of reasoning.",
    "higher": "Favour reasoning and application over recall, but keep each answerable in a minute.",
}

#: What "age-appropriate" means per key stage, in the terms a question is actually written in.
STAGE_NOTES: dict[str, str] = {
    "EYFS": "counting and naming, one idea per question, the simplest words",
    "KS1": "numbers to 20, very short sentences, concrete objects a child can picture",
    "KS2": "familiar contexts, whole numbers and simple fractions",
    "KS3": "one or two steps, direct application of the objective",
    "KS4": "GCSE style: standard procedures and short problem solving",
    "KS5": "A-level style: application and reasoning",
}


def stage_note(key_stage: str) -> str:
    """The note for this key stage, falling back to KS3 for anything unrecognised."""
    cleaned = key_stage.upper().replace(" ", "").replace("-", "")
    if cleaned.startswith("GCSE"):
        cleaned = "KS4"
    if cleaned.startswith("ALEVEL"):
        cleaned = "KS5"
    return STAGE_NOTES.get(cleaned, STAGE_NOTES["KS3"])


def quiz_prompt(
    *,
    count: int,
    topic: str,
    unit: str,
    subject: str,
    key_stage: str,
    year_group: str,
    band: Band,
    avoid: list[str],
) -> str:
    """The user half of the call. The topic is the subject matter; the rest places it."""
    lines = [
        f"Write {count} multiple-choice quiz questions on one topic.",
        f"Key stage: {key_stage}" + (f", year group: {year_group}" if year_group else ""),
        f"Subject: {subject}",
    ]
    if unit:
        lines.append(f"Unit: {unit}")
    lines += [
        f"Topic: {topic}",
        f"Difficulty: {band} — {_BAND_NOTES[band]}",
        f"Pitch it for {key_stage}: {stage_note(key_stage)}.",
        (
            "Stay on this topic: a question a learner could answer without having studied it "
            "tells us nothing, and one from the next topic along is unfair."
        ),
        (
            "Give each question a unique `id` (q1, q2, …), `marks` of 1, a `difficulty` of "
            "foundation or higher, and a one-sentence `explanation`."
        ),
    ]
    lines.append(VISUAL_RULES)
    if avoid:
        lines.append(
            "This topic already has these questions — write different ones:\n"
            + "\n".join(f"- {stem}" for stem in avoid[:20])
        )
    return "\n\n".join(lines)


__all__ = [
    "NAME",
    "STAGE_NOTES",
    "SYSTEM",
    "VERSION",
    "VISUAL_RULES",
    "quiz_prompt",
    "stage_note",
]
