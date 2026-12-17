"""Prompts for ``lesson-studio``. Each carries a NAME and VERSION recorded on every LLM call."""

from __future__ import annotations

import itertools
import json

from app.tools.lesson_studio.schemas import (
    AdaptInput,
    GenerateLessonInput,
    LessonContext,
    LessonPlan,
    PlanSection,
    RegenerateInput,
    RegenerateWeekInput,
    SchemeInput,
    ShapeInput,
)

ORGANISE_NAME = "lesson-studio.organise-class"
ORGANISE_VERSION = 2

ORGANISE_SYSTEM = (
    "You help a teacher set up a class profile. The teacher has described their class in their "
    "own words, typed or dictated (so expect run-on sentences and no punctuation). Sort what they "
    "SAID into fields. You organise; you never add.\n"
    "FIELDS\n"
    "- `attainment`: the class's overall attainment, only if the teacher says it. Value is one of "
    "`working-towards` (working towards target), `mixed` (mixed ability group), `expected` "
    "(at expected) or `greater-depth` (top set).\n"
    "- `need`: a learning need the teacher mentions for the class or some pupils. Value MUST be "
    "copied from the NEED OPTIONS list exactly; if what they said matches none, leave it out.\n"
    "- `prior-learning`: what the class has already learned or covered. Value is a short phrase "
    "in the teacher's terms.\n"
    "- `support-group`: a group the teacher already supports in a particular way. Value is a "
    "short name for what the group shares (e.g. 'EAL', 'Extension', 'Reading support'), never a "
    "list of pupils. `detail` is how they support it, `pupilCodes` the pupil codes they named "
    "for it.\n"
    "- `pupil`: a pupil the teacher refers to by a code or initials. Value is the code exactly as "
    "written, `detail` what they said about that pupil.\n"
    "RULES\n"
    "1. Every suggestion has `quote`: the teacher's own words it came from, copied character for "
    "character from the notes (a phrase, not the whole text). No quote, no suggestion.\n"
    "2. Never invent or infer a diagnosis, condition, attainment level, ability label, behaviour "
    "or characteristic the teacher did not state. 'He finds reading hard' is not dyslexia.\n"
    "3. Never output a pupil's name. If the teacher used a full name, leave that pupil out.\n"
    "4. British English. Answer only with JSON matching the schema."
)


def organise_prompt(*, notes: str, subject: str, year_group: str, need_options: list[str]) -> str:
    about = ", ".join(part for part in (subject, year_group) if part) or "not given"
    options = "\n".join(f"- {option}" for option in need_options) or "- (none: give no `need`)"
    return f"CLASS: {about}\nNEED OPTIONS:\n{options}\nTEACHER'S NOTES:\n<<<\n{notes}\n>>>"


# --- Lesson planner (#1237). Built from the deck's prompts (slides 17, 19, 21, 43), tightened for
# structured output. Every planner prompt shares these rules.

_COMMON_RULES = (
    "RULES FOR EVERYTHING YOU WRITE\n"
    "- British English. Age-appropriate for the year group, factually correct, practical in a real "
    "classroom with ordinary resources.\n"
    "- Respect what the teacher has already written: improve it, never discard their intention.\n"
    "- Plan for the class's attainment and learning needs, and use the strategies the teacher "
    "already uses with each support group.\n"
    "- Refer to pupils only by the codes given, never by name. Do not invent pupils.\n"
    "- Never invent pupil characteristics, previous learning, curriculum references, available "
    "resources or evidence of attainment: what the class profile and the teacher give is all "
    "that is confirmed. Clearly distinguish recommendations from confirmed information.\n"
    "- Curriculum: if TEACHER STANDARDS are given, align to them first and quote them as given. "
    "Never invent a curriculum code, statutory statement or resource that may not exist. Any "
    "standard you suggest yourself goes in `standards`; the teacher checks it against their "
    "framework, so suggest only references you are confident of, and none if unsure. A suggested "
    "standard fits the class's year group; when the topic is taught in an earlier year, use that "
    "year's standard and name the year in its text.\n"
    "- No generic filler, no repetition, no unnecessary complexity.\n"
    "- Answer only with JSON matching the schema."
)

GOALS_NAME = "lesson-studio.suggest-goals"
GOALS_VERSION = 2

GOALS_SYSTEM = (
    "Act as an experienced teacher and curriculum specialist. Suggest learning goals for one "
    "lesson.\n"
    "Each goal is clear, specific and measurable: it says what pupils will understand or be able "
    "to demonstrate by the end, not which activities they will do. Start with an actionable verb "
    "(explain, calculate, compare, evaluate, …), use the subject's academic terms, and keep it "
    "achievable within the lesson length for this class's attainment. One sentence each, at most "
    "30 words.\n"
    "If the teacher has written a goal, all three suggestions improve its clarity and "
    "effectiveness while keeping what they meant. Otherwise offer three distinct goals at "
    "slightly different levels of challenge.\n"
    "Return exactly three `goals`.\n" + _COMMON_RULES
)

#: #1269: the teacher's requests about length and timing are requirements, not suggestions.
_DETAIL_RULES = (
    "- TEACHER'S INSTRUCTIONS are requirements: follow every request about length, detail, "
    "structure or timing exactly, even where it makes a part long.\n"
    "- DETAIL THE TEACHER ASKED FOR lists, per part, the teacher's target length and the timed "
    "chunks. Write {where} to meet it: about that many words (a target to reach, not a limit "
    "to stop short of), and {chunks}. A part with no length set gets the full detail the lesson "
    "needs, never a summary. Go beyond the teacher's notes: develop them, do not repeat them. "
    "Write the main part at the level of detail of an experienced teacher's full plan: the "
    "tasks, the questions to ask with their answers, the examples to model and who works with "
    "whom.\n"
)

#: Who writes every lesson (#1302).
PERSONA = (
    "Act as an experienced classroom teacher, curriculum specialist and adaptive-teaching expert. "
)

_LINES = (
    "one line per chunk, each line starting with its time range from the start of the lesson "
    "('10\u201320 min: '), saying what the teacher does and what pupils do in that chunk; "
    "separate the lines with a line break"
)

SHAPE_NAME = "lesson-studio.shape-lesson"
SHAPE_VERSION = 3

SHAPE_SYSTEM = (
    "Act as an outstanding, experienced teacher and curriculum specialist. Shape one lesson from "
    "the teacher's structure and notes.\n"
    "- Keep the teacher's sections in their order; give each a realistic `minutes` so the total "
    "equals the lesson length exactly. Where the teacher wrote notes, build on them; where a "
    "section is empty, write a realistic, engaging activity.\n"
    "- Sequence the lesson logically: activate prior knowledge, introduce new ideas clearly, then "
    "give meaningful independent practice.\n"
    "- Every section has a `checkForUnderstanding`: how the teacher will see who has got it "
    "(questioning, mini whiteboards, hinge question, exit ticket, …). Checking understanding is "
    "always included, even when formal assessment is not.\n"
    "- Use only the resources the teacher listed plus everyday classroom materials.\n"
    "- `improvements`: gaps, weaknesses or unrealistic expectations in the teacher's input, each "
    "with a practical fix (for example too much content for the time). Empty if there are none.\n"
    "- Add `keyVocabulary` and common `misconceptions` for this topic.\n"
    + _DETAIL_RULES.format(where="that section's `activity`", chunks=_LINES)
    + _COMMON_RULES
)

LESSON_NAME = "lesson-studio.generate-lesson"
LESSON_VERSION = 4

LESSON_SYSTEM = (
    PERSONA + "Write a complete, classroom-ready lesson from the agreed lesson shape, the class "
    "profile and the teacher's preferences: a developed plan a colleague could "
    "teach from, never a summary of the teacher's notes.\n"
    "- `overview`: a short title, a two-sentence summary, the learning objectives (the agreed "
    "goal first), pupil-facing success criteria ('I can …'), key vocabulary and the prior "
    "knowledge it builds on.\n"
    "- `sequence`: one stage per section of the agreed shape, same order and minutes (they add "
    "up to the lesson length). `teacherDoes` and `pupilsDo` sum the stage up in a sentence or "
    "two; `checkForUnderstanding` is the stage's main check.\n"
    "- `chunks`, in every stage: the stage split into timed chunks that cover its minutes "
    "exactly, `start` and `end` counted in minutes from the start of the lesson. Each chunk "
    "has `teacherDoes` (what the teacher does and says), `pupilsDo` (the pupil activity), "
    "`modelling` (the model or worked example the teacher shows, written out), `questions` "
    "(targeted questions, each with its `expectedAnswer`), `checkForUnderstanding`, `support` "
    "(for the support groups and pupil codes this chunk matters for: `who` names them exactly "
    "as given and `how` says what the teacher or TA does, using that group's strategy and the "
    "pupil's note), `extension` (for pupils ready for more), `taGuidance` (what a teaching "
    "assistant does, if one is with the class) and `contingency` (what to do if pupils "
    "struggle or finish early). Leave a field empty only when it does not apply to that chunk. "
    "Build the support into the activities themselves, never as generic differentiation.\n"
    "- `teacherScript`: what the teacher says and asks at each stage, concise and natural.\n"
    "- `pupilActivities`: the tasks pupils complete, with clear instructions, support for those "
    "who need it and a challenge for those ready for more.\n"
    "- `resources`: only what the lesson actually uses; never invent a named published resource.\n"
    "- `differentiation`: support, challenge, and an adaptation for each learning need of the "
    "class.\n"
    "- `assessment`: 4 to 6 questions with accurate, complete answers, mixed kinds; the "
    "misconceptions to watch for with how to correct them; and an exit ticket.\n"
    "- `recommendations`: anything you advise that the teacher has not confirmed (a resource "
    "to prepare, an assumption about the class to check, a TA if none is recorded), each "
    "phrased as advice. Never present these as facts elsewhere in the plan.\n"
    + _DETAIL_RULES.format(
        where="that stage's `chunks`",
        chunks="one chunk per timed chunk listed, with exactly those `start` and `end` minutes",
    )
    + _COMMON_RULES
)

QA_NAME = "lesson-studio.quality-check"
QA_VERSION = 4

QA_SYSTEM = (
    "Review a generated lesson against the teacher's instructions and class profile before the "
    "teacher sees it.\n"
    "Check educational accuracy (especially every assessment answer and expected answer), "
    "completeness, age suitability, differentiation for the class's needs, realistic timings "
    "that add up to the lesson length, assessment quality and alignment with the learning "
    "objectives. Look for missing parts, irrelevant content, excessive text, contradictions, "
    "pupil names, and invented resources or curriculum references.\n"
    "Return `issues`: one per problem, with the section, `major` for anything wrong or unsafe to "
    "teach and `minor` for polish. `problem` and `correction` are each ONE plain sentence of at "
    "most 30 words, written for the teacher: state the finding, never your working or checks.\n"
    "If there is any issue, also return `plan`: the whole lesson with only the necessary "
    "corrections made. Keep every part the teacher wrote or that has no issue word for word. If "
    "there are no issues, return no `plan`.\n"
    "Detail the teacher asked for (DETAIL THE TEACHER ASKED FOR, or their instructions) is "
    "never excessive: never shorten it or merge its timed chunks. A part that falls short of the "
    "length or timed chunks asked for is a `major` issue; fix it in `plan`.\n" + _COMMON_RULES
)

SECTION_NAME = "lesson-studio.regenerate-section"
SECTION_VERSION = 2

SECTION_SYSTEM = (
    "Act as an experienced, outstanding teacher. Rewrite ONE section of an existing lesson, "
    "following the teacher's instruction for it. The rest of the lesson stays exactly as it is, "
    "so the new section must fit it: same goal, same timings and phases, same vocabulary.\n"
    + _COMMON_RULES
)


def context_block(context: LessonContext) -> str:
    """The class and lesson, as every planner prompt states them."""
    groups = "\n".join(
        f"- {group.name}: {group.strategy or 'no strategy given'}"
        for group in context.support_groups
    )
    lines = [
        f"SUBJECT: {context.subject}",
        f"YEAR GROUP: {context.year_group or 'not given'}",
        f"CURRICULUM: {context.curriculum_name or 'not given'}"
        + ("" if context.curriculum_kind == "hub" else " (named by the teacher, not mirrored)"),
        f"CLASS: {context.class_name or 'not given'}",
        f"ATTAINMENT: {context.attainment or 'not given'}",
        f"LEARNING NEEDS: {', '.join(context.needs) or 'none recorded'}",
        f"ALREADY LEARNED: {context.prior_learning or 'not recorded'}",
        f"SUPPORT GROUPS:\n{groups or '- none'}",
        f"PUPILS (codes only, as recorded by the teacher):\n{pupils_block(context) or '- none'}",
        *([f"UNIT: {context.unit}"] if context.unit.strip() else []),
        f"TOPIC: {context.topic}",
        f"LESSON LENGTH: {context.duration_minutes} minutes",
        f"TEACHER STANDARDS:\n{context.teacher_standards or '(none supplied)'}",
    ]
    reflections = reflections_block(context)
    if reflections:
        lines.append(reflections)
    return "\n".join(lines)


def pupils_block(context: LessonContext) -> str:
    """One line per pupil: code, groups and the teacher's note, or '' for a class with none."""
    rows = []
    for pupil in context.pupils:
        line = f"- {pupil.code}"
        if pupil.groups:
            line += f" (groups: {', '.join(pupil.groups)})"
        if pupil.note.strip():
            line += ": " + " ".join(pupil.note.split())
        rows.append(line)
    return "\n".join(rows)


OUTCOME_WORDS = {
    "achieved": "goal achieved",
    "mostly": "goal mostly achieved",
    "revisit": "goal needs revisiting",
    "not-assessed": "goal not assessed",
}


def reflections_block(context: LessonContext) -> str:
    """The teacher's reflections on recent lessons with this class, or '' when there are none."""
    if not context.reflections:
        return ""
    rows = []
    for item in context.reflections:
        name = item.lesson or "A lesson"
        parts = [
            f"- {name} ({item.date})" if item.date else f"- {name}",
            OUTCOME_WORDS[item.outcome],
        ]
        if item.next_time:
            parts.append("next time: " + "; ".join(item.next_time))
        if item.notes.strip():
            parts.append("notes: " + " ".join(item.notes.split()))
        rows.append(", ".join(parts))
    return (
        "THE TEACHER'S REFLECTIONS ON RECENT LESSONS WITH THIS CLASS (newest first). Act on them: "
        "revisit what was not secure and apply the 'next time' points:\n" + "\n".join(rows)
    )


def goals_prompt(context: LessonContext, current_goal: str) -> str:
    own = current_goal.strip() or "(none: suggest three)"
    return f"{context_block(context)}\nTEACHER'S GOAL:\n{own}"


#: The default for a main part of at least this many minutes: about 200 words, 10-minute chunks.
DETAILED_MAIN_MINUTES = 20
_CHUNK = {"every-10": 10, "every-5": 5, "minute": 1}


def _chunks(start: int, minutes: int, every: int) -> str:
    """'10\u201320 min, 20\u201330 min, …' for a part from `start` lasting `minutes`."""
    if every == 1:
        return f"one line per minute from {start} to {start + minutes} min"
    edges = [*range(start, start + minutes, every), start + minutes]
    return ", ".join(f"{a}\u2013{b} min" for a, b in itertools.pairwise(edges))


def detail_block(requests: list[PlanSection], parts: list[tuple[str, str, int]]) -> str:
    """
    What the teacher asked of each part (#1269), against the lesson's parts in order (phase,
    title, minutes). A request is matched by position when the structures line up, else to the
    next part of the same phase. A long main part with no breakdown set gets 10-minute chunks;
    with no length set, the AI writes the detail the lesson needs (#1302).
    """
    if not parts:
        return ""
    aligned = len(requests) == len(parts) and all(
        r.phase == p[0] for r, p in zip(requests, parts, strict=True)
    )
    queue = list(requests)
    lines: list[str] = []
    start = 0
    for index, (phase, title, minutes) in enumerate(parts):
        if aligned:
            request: PlanSection | None = requests[index]
        else:
            request = next((r for r in queue if r.phase == phase), None)
            if request is not None:
                queue.remove(request)
        words = request.words if request else 0
        breakdown = request.breakdown if request else ""
        long_main = phase == "main" and minutes >= DETAILED_MAIN_MINUTES
        if breakdown == "" and long_main:
            breakdown = "every-10"
        every = _CHUNK.get(breakdown, 0)
        wants: list[str] = []
        if words:
            wants.append(f"about {words} words")
        if every and minutes > every:
            wants.append(f"timed chunks: {_chunks(start, minutes, every)}")
        if wants:
            span = f"minutes {start}\u2013{start + minutes}" if minutes else "its own time"
            lines.append(
                f"- Part {index + 1}, {title or phase} ({phase}, {span}): " + "; ".join(wants)
            )
        start += minutes
    if not lines:
        return ""
    return "DETAIL THE TEACHER ASKED FOR (requirements):\n" + "\n".join(lines)


def _choices(title: str, items: list[str]) -> str:
    return f"{title}: {', '.join(items) if items else 'none chosen'}"


def shape_prompt(payload: ShapeInput) -> str:
    sections = "\n".join(
        f"{index}. {section.phase} — {section.title or section.phase}"
        + (f" ({section.minutes} min)" if section.minutes else "")
        + f"\n   Teacher's notes: {section.teacher_notes.strip() or '(empty)'}"
        for index, section in enumerate(payload.sections, start=1)
    )
    return "\n".join(
        [
            context_block(payload.context),
            f"LEARNING GOAL: {payload.goal}",
            f"STRUCTURE:\n{sections}",
            detail_block(
                payload.sections,
                [(s.phase, s.title or s.phase, s.minutes) for s in payload.sections],
            ),
            _choices("RESOURCES AVAILABLE", payload.resources),
            _choices("DIFFERENTIATION WANTED", payload.differentiation),
            _choices("ASSESSMENT WANTED", payload.assessment),
            f"TEACHER'S INSTRUCTIONS: {payload.instructions.strip() or 'none'}",
        ]
    )


def lesson_prompt(payload: GenerateLessonInput) -> str:
    return "\n".join(
        [
            context_block(payload.context),
            f"LEARNING GOAL: {payload.goal}",
            "AGREED LESSON SHAPE (JSON):",
            payload.shape.model_dump_json(by_alias=True),
            detail_block(
                payload.sections,
                [(s.phase, s.title, s.minutes) for s in payload.shape.sections],
            ),
            _choices("RESOURCES AVAILABLE", payload.resources),
            _choices("DIFFERENTIATION WANTED", payload.differentiation),
            _choices("ASSESSMENT WANTED", payload.assessment),
            f"TEACHER'S INSTRUCTIONS: {payload.instructions.strip() or 'none'}",
        ]
    )


def qa_prompt(payload: GenerateLessonInput, plan: LessonPlan) -> str:
    return "\n".join(
        [
            lesson_prompt(payload),
            "GENERATED LESSON (JSON):",
            plan.model_dump_json(by_alias=True),
        ]
    )


def section_prompt(payload: RegenerateInput) -> str:
    return "\n".join(
        [
            context_block(payload.context),
            f"LEARNING GOAL: {payload.goal}",
            "CURRENT LESSON (JSON):",
            payload.plan.model_dump_json(by_alias=True),
            f"SECTION TO REWRITE: {payload.section}",
            f"TEACHER'S INSTRUCTION: {payload.instructions.strip() or 'make it better'}",
        ]
    )


ADAPT_NAME = "lesson-studio.adapt-lesson"
ADAPT_VERSION = 1

ADAPT_SYSTEM = (
    "Act as an experienced, outstanding teacher. Adapt an existing lesson for a different class. "
    "Keep the topic, the learning goal, the order of the lesson and its best ideas. Change what "
    "this class needs: the pitch, examples and questions for its attainment and prior learning; "
    "support and an adaptation for each of its learning needs and support groups; challenge for "
    "those ready for more; and timings that add up to its lesson length. Return the whole "
    "lesson in the same structure, with every part adapted, not only the differentiation: "
    "each stage's `chunks` too, with their `support` naming this class's groups and pupil "
    "codes, never the other class's.\n" + _COMMON_RULES
)


def adapt_prompt(payload: AdaptInput) -> str:
    source = payload.source_class.strip() or "another class"
    return "\n".join(
        [
            context_block(payload.context),
            f"LEARNING GOAL: {payload.goal}",
            f"THE LESSON AS PLANNED FOR {source} (JSON):",
            payload.plan.model_dump_json(by_alias=True),
            "Adapt it for the class above.",
        ]
    )


# --- Templates (#1239, slides 41-42) ------------------------------------------------------------

ANALYSE_NAME = "lesson-studio.analyse-template"
ANALYSE_VERSION = 1

ANALYSE_SYSTEM = (
    "Act as an expert educational document analyst and template specialist. You are given every "
    "piece of text in a school's Word lesson-plan template or PowerPoint lesson deck, one per "
    "line as `id | where | context | text`. Identify its educational structure, section "
    "headings, teaching methodology, recurring layouts and school-specific terminology.\n"
    "First decide what the file is. A BLANK TEMPLATE has labels, guidance and empty boxes or "
    "placeholders like [Unit / Lesson Title]. A FINISHED LESSON is a real lesson a school uses "
    "as its model: its headings, box titles and routines stay, but everything about that "
    "lesson's topic (titles, objectives, questions, tasks, examples, model texts, vocabulary, "
    "instructions written for that topic, prompts on a whiteboard slide) is replaced by the "
    "next lesson's content.\n"
    "Then decide, for each piece, whether it is FIXED (branding, headings, box titles, labels, "
    "standing instructions that apply to every lesson, routines such as greetings or prayers, "
    "slide numbers) or a FIELD a new lesson fills (an empty cell or box next to a label, a "
    "placeholder, guidance a teacher answers, or any topic content in a finished lesson). "
    "Topic content that no educational field fits is CLEAR (emptied).\n"
    "Return ONLY the pieces that are fields or clear; everything you leave out stays fixed. "
    "For each: `field` (the closest educational field from the list), `label` (the "
    "template's own name for it, e.g. 'Big Question', 'WE DO'), `purpose` (one short sentence: "
    "what a teacher writes there), `mode`, `confidence` (0 to 1) and `needsConfirmation` when "
    "you are unsure. Modes: 'replace' writes over the text; 'append' keeps guidance questions "
    "or prompts in the cell and writes the answer below them; 'inline' keeps a label that "
    "starts the same text (e.g. 'Date: 22/09/2026' keeps 'Date:') and replaces what follows.\n"
    "A piece that only shows a duration ('5 min', '2 mins') is ALWAYS the field 'timing'. "
    "Pieces that name curriculum standards are 'standards'. Links or codes only the teacher "
    "can supply (a quiz link, a page number in their textbook) stay FIXED. Use 'other' with a "
    "clear label when nothing else fits.\n"
    "Also return `summary` (two sentences about the template, saying whether it is a blank "
    "template or a finished lesson), `sections` (its main sections in its own words, in "
    "order) and `repeatableSlides` (for a deck: slide numbers whose layout could be used "
    "again for another activity of the same kind; empty for Word).\n"
    "Do not invent requirements or assume unclear sections: mark them needsConfirmation. "
    "Preserve the original terminology."
)


def analyse_prompt(kind: str, lines: list[str]) -> str:
    what = "PowerPoint lesson deck" if kind == "pptx" else "Word lesson-plan template"
    return f"THE {what.upper()} (id | where | context | text):\n" + "\n".join(lines)


FILL_NAME = "lesson-studio.fill-template"
#: Version 4 (#1317): carry every item and each part's check; Word boxes hold the lesson.
FILL_VERSION = 4

FILL_SYSTEM = (
    "Act as an outstanding teacher and curriculum specialist. Write the content of one lesson "
    "into a school's own template. You are given the lesson (already planned and checked), the "
    "class, and the template's editable fields: id, field, the template's label, its purpose, "
    "the slide, the most characters it can hold, and the text an old lesson had there (only "
    "to show the kind and length of content: never copy it, and never leave references to "
    "the old lesson's topic).\n"
    "Return a value for EVERY field id. Follow the template's terminology, respect each "
    "character limit, and keep each value to what that field asks for: an 'I DO' box holds "
    "the teacher's modelling, a 'Success Criteria' line holds one criterion, a timing holds "
    "the minutes like '8 min'. Put separate items on separate lines, without bullet "
    "characters. When the old text starts with a label and a colon ('Date:', 'L.O:'), write "
    "only what follows the label. Write for the teacher and the pupils of this class; use "
    "pupil codes only.\n"
    "Use only what the lesson contains: no invented resources, links, page numbers or "
    "curriculum claims. Carry nothing over from the old lesson: not its page references, "
    "texts, poems, names, places, examples or topic words. "
    "Carry everything the lesson has into the template: when it has fewer boxes than the lesson "
    "has items, put the remaining items in the last box of that kind, one per line, and choose "
    "only when a box's limit cannot hold them all; when it has more, leave the spare ones "
    "empty ('').\n"
    "A box for the main activities or the lesson's sequence carries the lesson's timed "
    "breakdown in full, one line per time chunk, with what the teacher does, what pupils do "
    "and each part's check for understanding, as far as its limit allows: never summarise a "
    "detailed main part into a sentence.\n"
    "A deck's repeatable slides may be used again: only when the lesson has more parts of "
    "that kind than the deck has slides, return `copies` (at most 3), each naming the slide "
    "it repeats and values for that slide's field ids."
)


#: Version 2 (#1262): an example plan the school filled in, when the teacher gave one.
FILL_EXAMPLE = (
    "AN EXAMPLE PLAN THIS SCHOOL FILLED IN WITH THIS TEMPLATE (another lesson, for the standard "
    "only):\n{example}\n\n"
    "Match the example's standard: how much each section says, how detailed and specific it is, "
    "its tone, and how it sets things out (steps, timings, questions to ask, who does what). "
    "Where the example writes several sentences or steps in a section, write as fully for this "
    "lesson, within each field's character limit. Never copy the example's content: not its "
    "topic, texts, names, examples, resources or wording. Everything you write comes from THE "
    "LESSON above.\n\n"
)


def fill_prompt(
    lesson: str, details: str, fields: list[str], repeatable: list[int], example: str = ""
) -> str:
    slides = ", ".join(str(n) for n in repeatable) or "none"
    standard = FILL_EXAMPLE.format(example=example.strip()) if example.strip() else ""
    return (
        f"THE LESSON DETAILS:\n{details}\n\nTHE LESSON (JSON):\n{lesson}\n\n"
        f"{standard}"
        f"REPEATABLE SLIDES: {slides}\n\n"
        "THE FIELDS TO WRITE (id | field | label | purpose | slide | max characters | old text):\n"
        + "\n".join(fields)
    )


# --- Schemes of Learning (#1240, slide 22) ------------------------------------------------------

SCHEME_NAME = "lesson-studio.plan-scheme"
#: Version 2 (#1320): the teacher's own table headings, words per column and `cells`.
SCHEME_VERSION = 2
WEEK_NAME = "lesson-studio.regenerate-week"
WEEK_VERSION = 2

SCHEME_LAYOUTS = {
    "term-overview": (
        "TERM OVERVIEW: a scannable plan of the term. Each week names its unit and focus, one "
        "clear objective, its lessons and the assessment point. Keep `support` to one short line "
        "or leave it empty."
    ),
    "weekly-sequence": (
        "WEEKLY LEARNING SEQUENCE: the lessons build step by step. Each lesson title says what "
        "pupils will learn, and each week starts by retrieving what came before. Keep `support` "
        "to one short line or leave it empty."
    ),
    "inclusive": (
        "INCLUSIVE LEARNING PLAN: every week's `support` gives concrete adaptations for this "
        "class's learning needs and each support group (by group name, using the strategies the "
        "teacher already uses), vocabulary to pre-teach, and stretch for those ready for more."
    ),
}

SCHEME_SYSTEM = (
    "Act as an experienced head of department planning a scheme of learning for one class. "
    "Plan exactly the number of weeks asked for, numbered from 1. Teach the units in the order "
    "given, give each unit weeks in proportion to its topics, and cover every listed topic; when "
    "a topic comes from the curriculum, use its name as given. Each week has: `unit` (as given), "
    "`topic` (that week's focus), one measurable `objective` starting with a verb, exactly the "
    "number of `lessons` asked for (one short title each), `assessment` (how the teacher will "
    "know: a quiz, task or question, with an end-of-unit assessment in the unit's last week), "
    "`support`, and `standards` for that week. Respect the TEACHER NOTES (dates, trips, "
    "priorities). `overview` is two or three sentences on how the term builds.\n" + _COMMON_RULES
)


def scheme_block(payload: SchemeInput) -> str:
    units = "\n".join(
        f"{index}. {unit.title}"
        + (f": {'; '.join(unit.topics)}" if unit.topics else " (choose sensible topics)")
        for index, unit in enumerate(payload.units, 1)
    )
    source = (
        "from the curriculum"
        if payload.context.curriculum_kind == "hub"
        else "named by the teacher"
    )
    return "\n".join(
        [
            context_block(payload.context).replace("TOPIC:", "SCHEME TITLE:", 1),
            f"LAYOUT: {SCHEME_LAYOUTS[payload.layout]}",
            f"WEEKS: {payload.weeks}",
            f"LESSONS PER WEEK: {payload.lessons_per_week}",
            f"UNITS AND TOPICS ({source}):\n{units}",
            f"TEACHER NOTES:\n{payload.notes.strip() or '(none)'}",
            columns_block(payload),
        ]
    ).rstrip()


#: What each field of a week is, for the teacher's headings that name one (#1320).
_COLUMN_FIELDS = {
    "unit": "the week's `unit` (as given)",
    "topic": "the week's focus (`topic`)",
    "objective": "the week's `objective`",
    "lessons": "the week's lesson titles (`lessons`)",
    "assessment": "the week's `assessment`",
    "support": "the week's `support`",
    "standards": "the week's `standards`",
}


def columns_block(payload: SchemeInput) -> str:
    """The teacher's own table (#1320): every heading filled, at the length asked for."""
    lines: list[str] = []
    for column in payload.columns:
        heading = column.heading.strip()
        if column.field in ("week", "dates"):
            continue
        size = f", about {column.words} words" if column.words else ""
        if column.field:
            lines.append(f'- "{heading}": {_COLUMN_FIELDS[column.field]}{size}.')
        else:
            lines.append(
                f'- "{heading}": a column of its own: in `cells`, '
                f'{{"heading": "{heading}", "text": ...}}{size}.'
            )
    if not lines:
        return ""
    return (
        "TABLE HEADINGS THE TEACHER CHOSE (the school's own table: fill every heading for every "
        "week, reading each heading as the school means it; where a heading gives a number of "
        "words, write about that many for each week):\n" + "\n".join(lines)
    )


def scheme_prompt(payload: SchemeInput) -> str:
    return f"{scheme_block(payload)}\nPlan the scheme."


WEEK_SYSTEM = (
    "Act as an experienced head of department improving one week of a scheme of learning. "
    "Rewrite only the week asked for so it follows on from the week before and leads into the "
    "week after. Keep its unit unless the teacher asks otherwise, keep the same number of "
    "lessons, and follow the TEACHER'S REQUEST when there is one. Return just that week, with "
    "the same fields as the others.\n" + _COMMON_RULES
)


def week_prompt(payload: RegenerateWeekInput) -> str:
    weeks = [week.model_dump(by_alias=True, exclude={"standards"}) for week in payload.weeks]
    request = payload.instruction.strip() or "(none: make it stronger and better sequenced)"
    return "\n".join(
        [
            scheme_block(payload.scheme),
            "THE SCHEME SO FAR (JSON):",
            json.dumps(weeks, ensure_ascii=False),
            f"WEEK TO REWRITE: {payload.number}",
            f"TEACHER'S REQUEST: {request}",
        ]
    )
