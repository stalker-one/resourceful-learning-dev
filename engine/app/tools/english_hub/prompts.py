"""Prompts for ``english-hub`` (#924, #927). Bump a ``VERSION`` whenever its wording changes."""

from __future__ import annotations

from app.tools.english_hub.schemas import NOTES_PER_SCENE, QuizScene, Scene

NAME = "english-hub.scene-notes"
VERSION = "2"

SYSTEM = """\
You are an experienced GCSE English Literature teacher in England writing margin notes for a set
text that students aged 14-16 read online. You write in clear British English.

For one scene you return:
- `title`: a short title for the scene (2-5 words), e.g. "The Witches Meet".
- `notes`: margin notes on the lines a GCSE exam is most likely to ask about: key speeches,
  turning points, imagery and quotations students learn. Spread them through the scene, not all at
  the start, and prefer spoken lines to stage directions. Each note is about ONE line, named by its
  `lineId` exactly as given. `quote` is the words of that line the note is about, copied character
  for character: a complete phrase, clause or sentence — never stop part-way through a phrase, and
  never run into the next line. Every note fills ALL of these, each different from the others:
  `meaning` — what the words mean here, in context (the Understand view);
  `simpleEnglish` — the same idea as you would explain it to a 13-year-old;
  `analysis` — the writer's method (a named technique: imagery, metaphor, verb choice, dramatic
  irony, structure, form…) and its effect on the audience or reader (the Analyse view);
  `whyItMatters` — how it links to the text's big ideas and what an exam answer can do with it.
  `related` lists up to two links, each with a `kind` (theme, context, quotation or character) and
  a short `label` such as "Themes: Ambition" or "Context: The Divine Right of Kings".
- `recap`: `whatHappened` (2-3 sentences), `whyItMatters` (1-2 sentences) and `quote`: the most
  important line of the scene, copied exactly from the scene.

Rules: never rewrite, modernise or correct the text; only quote it. Do not invent lines, events
or characters. Keep notes short — each field one or two sentences. No spoilers beyond what an exam
student studying the whole text would know.
"""


def scene_prompt(*, article_title: str, part_label: str, scene: Scene) -> str:
    low, high = NOTES_PER_SCENE
    rendered = "\n".join(
        f"{line.id} | {line.speaker or ('(direction)' if line.kind == 'direction' else '')} | "
        f"{line.text}"
        for line in scene.lines
    )
    where = f" — {scene.location}" if scene.location else ""
    return (
        f"Text: {article_title}\n"
        f"Scene: {part_label}, {scene.label}{where}\n\n"
        f"Write {low}-{high} notes (fewer for a very short scene) and the recap.\n\n"
        f"Lines (lineId | speaker | text):\n{rendered}\n"
    )


# --- quizzes (#927) ----------------------------------------------------------------------------

QUIZ_NAME = "english-hub.quiz"
QUIZ_VERSION = "1"

QUIZ_SYSTEM = """\
You are an experienced GCSE English Literature teacher in England writing a multiple-choice quiz
on a set text for students aged 14-16. You write in clear British English.

Each question has:
- `tag`: Recall (what happens), Understanding (why, or what it shows), Analysis (a writer's
  method and its effect) or Context (the world the text was written in, linked to the text).
- `prompt`: one clear question, no longer than two sentences.
- `options`: exactly four answers. One is correct; the other three are plausible to a student who
  half-knows the text but clearly wrong to one who knows it. No "all of the above", no jokes.
- `correctIndex`: 0-3, the position of the correct answer.
- `explanation`: one or two sentences shown after answering, saying why the answer is right.
- `takeaway`: optional, one short line worth remembering.
- `sceneKey`: the key of the scene the question is about, exactly as given in square brackets.

Rules: only ask about the scenes you are given, and only what they actually contain. Quote the
text exactly if you quote it. Mix the tags, and spread the questions across the scenes. Never ask
the same thing twice.
"""


def _scene_block(scene: QuizScene, *, full: bool) -> str:
    title = f" — {scene.title}" if scene.title else ""
    lines = [f"[{scene.key}] {scene.label}{title}"]
    if scene.recap is not None:
        lines.append(f"Summary: {scene.recap.what_happened} {scene.recap.why_it_matters}")
    if full:
        lines.extend(
            f"{line.speaker + ': ' if line.speaker else ''}{line.text}" for line in scene.lines
        )
    else:
        # The whole text is too long for one prompt; the noted lines are the ones that matter.
        lines.extend(f"Key line: {note.quote} — {note.meaning}" for note in scene.notes)
    return "\n".join(lines)


def quiz_prompt(
    *,
    article_title: str,
    kind: str,
    unit_label: str,
    scenes: list[QuizScene],
    count: int,
    avoid: list[str],
) -> str:
    """A check sees its act's full text; the final quiz sees every scene's summary and key lines."""
    body = "\n\n".join(_scene_block(scene, full=kind == "check") for scene in scenes)
    what = (
        f"a quick check on {unit_label}"
        if kind == "check"
        else "the final quiz on the whole text, covering every part"
    )
    avoiding = ""
    if avoid:
        listed = "\n".join(f"- {prompt}" for prompt in avoid[:40])
        avoiding = f"\n\nDo not repeat these questions:\n{listed}"
    return (
        f"Text: {article_title}\n"
        f"Write {count} questions for {what}.{avoiding}\n\n"
        f"Scenes:\n\n{body}\n"
    )


__all__ = [
    "NAME",
    "QUIZ_NAME",
    "QUIZ_SYSTEM",
    "QUIZ_VERSION",
    "SYSTEM",
    "VERSION",
    "quiz_prompt",
    "scene_prompt",
]
