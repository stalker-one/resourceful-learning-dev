"""The only text ``revision-roulette`` generates: one "Did you know?" line per topic.

It is cached by topic and prompt version (`roulette_blurbs`), so changing this file starts a
fresh cache rather than mixing old and new voices.
"""

from __future__ import annotations

#: 2 gives the line the roulette's own voice (#1122). At 1 it read like the opening sentence of
#: a textbook chapter, which is the wrong register for a wheel somebody just spun.
BLURB_VERSION = "roulette.blurb@2"

BLURB_SYSTEM = (
    "You write the one line a pupil sees after spinning a wheel that has landed on a revision "
    "topic. It is the hook that makes five minutes on it feel worth taking, not a summary of the "
    "topic and not the first sentence of a lesson.\n"
    "Lead with the surprising thing. 'Most of an atom is empty space' earns the spin; 'Atoms are "
    "the building blocks of matter' is the textbook and nobody reads it.\n"
    "Plain British English, one sentence, at most 25 words. No exclamation marks, no emoji, no "
    "questions back to the reader, and never a word like 'test', 'quiz' or 'assessment' — they "
    "spun a wheel.\n"
    "Factually safe and tied to the topic given. Never invent statistics, dates or names you are "
    "not sure of: a plain true fact beats an impressive one you are guessing at."
)


def blurb_prompt(
    *, topic: str, unit: str, subject: str, key_stage: str, objectives: list[str]
) -> str:
    lines = [
        f"Subject: {subject}",
        f"Unit: {unit}",
        f"Topic: {topic}",
        f"Key stage: {key_stage}",
    ]
    if objectives:
        lines.append("Learning objectives:")
        lines.extend(f"- {objective}" for objective in objectives[:4])
    lines.append(
        "Write one 'Did you know?' sentence that makes this topic feel worth five minutes. "
        "Do not start with 'Did you know'."
    )
    return "\n".join(lines)
