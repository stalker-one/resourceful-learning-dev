"""Prompts for ``flashcards``: a deck of recall cards for one curriculum topic (#129)."""

from __future__ import annotations

from app.tools.flashcards.schemas import MAX_BACK, MAX_BULLET, MAX_FRONT, Band, Style

NAME = "flashcards.topic"
#: 2 adds the eight new picture kinds and the deictic check (#954).
#: 3 asks for `detail` and `icon`: the bullets and the picture on the answer side, and a
#: `back` that is the answer alone rather than the answer plus its reasoning (#1037).
#: 4 narrows `icon` to answers naming a thing with a picture. At 3 the model pictured the
#: *idea* instead — a dice for "random", a falling chart for "less" (#1059).
#: 5 stops a card asking about a picture it does not carry, and stops the answer tiles
#: turning a flashcard into a multiple-choice quiz (#1118).
VERSION = 5

SYSTEM = (
    "You are an experienced UK teacher writing revision flashcards for learners aged 5-18. "
    "A flashcard is one idea: a short prompt on the front and the thing to recall on the back. "
    "It is not a quiz question — there are no options, nothing is marked, and the learner judges "
    "themselves, so the back must be short enough to check against in a second and specific "
    "enough that there is no argument about whether they knew it.\n"
    "Write a front that cannot be answered by reading it. 'Photosynthesis' is a front; 'What is "
    "photosynthesis, which is how plants make food?' is the answer with a question mark after it. "
    "Never put the back's words in the front.\n"
    f"Keep the front under {MAX_FRONT} characters and the back under {MAX_BACK}. Use British "
    "English and the vocabulary of the key stage. Give every card a `hint` only where a learner "
    "could genuinely be stuck and one word would unstick them; leave it empty otherwise.\n"
    "The `back` is the answer and nothing else: a word, a number, a name, or one short "
    "sentence. Never two sentences, never the reasoning — a learner checks it in a second and "
    "says whether they knew it. Everything that explains goes in `detail`.\n"
    "`detail` is a list of SHORT bullets, not a paragraph: two or three lines, each one a "
    f"single point, each under {MAX_BULLET} characters. The first bullet gives the reason; the "
    "rest give the rule or a worked example. Never restate the back.\n"
    "`icon` is one emoji, and ONLY when the answer names a physical thing with an obvious "
    "picture: a leaf, a volcano, a coin, a thermometer, a magnet. Leave it EMPTY for anything "
    "abstract — a process, a rule, a relationship, a quantity, a cause. Most answers above "
    "KS2 are abstract, so empty is the normal result: an empty `icon` is a correct answer, "
    "not a gap to fill.\n"
    "Never picture the *idea* instead of the thing. A dice for 'random', a falling chart "
    "for 'decreases', a lightbulb for 'an idea' are all wrong — the learner stops to work "
    "out what the picture has to do with the answer, which is worse than no picture.\n"
    "Write all of it for the age: at KS1 two bullets of six or seven words a six-year-old "
    "could read aloud; at KS2 two or three short ones; at KS3 three; at GCSE three in the words "
    "a mark scheme would want. Never "
    "include names, contact details, or anything unsuitable for children. Answer only with JSON "
    "matching the schema."
)

#: The visual half of the contract, shared in spirit with the quiz (#911).
#:
#: A card front can promise a picture exactly as a quiz stem can — "how many stars?" on a card is
#: as unanswerable without the stars. The rule is the same and so is the renderer, so the wording
#: here mirrors the quiz's deliberately.
TILE_RULES = (
    "This deck is for the youngest readers, so most cards should be **answered by choosing a "
    "picture** rather than by turning the card over. Fill in `options` on a card whenever the "
    "answer is one of a few things a child could point at:\n"
    "1. Give **three** options. Exactly one has `correct: true`.\n"
    "2. Give each option a short `label` — a single word wherever the answer is a single "
    "word.\n"
    "3. Give each option an `icon`: **one emoji** that shows the thing. A cap is 🧢, a cat is "
    "🐱, a bat is 🦇. A child who cannot yet read the word can still answer from the picture, "
    "which is the entire point. Leave `icon` empty only when the answer genuinely has no "
    "picture, such as a number.\n"
    "4. The two wrong options must be **plausible and distinct** — things from the same family "
    "that a learner might really confuse. Never a joke, never an obviously silly answer, and "
    "never the same thing twice.\n"
    "4b. **The three pictures must look different from each other.** The whole card rests on a "
    "child telling them apart at a glance, so if the only honest emoji for all three is the same "
    "glyph — three coins, three banknotes, three bar charts — there is no card here. Write it as "
    "an ordinary recall card instead. A row of identical circles with the answer written under "
    "each one is not a question; it is the answer three times.\n"
    "4c. **Never ask the learner to identify one object among look-alikes.** 'Which coin is "
    "this?' needs the coin on the card, and you cannot draw a coin. Ask what the thing is worth, "
    "what it is for, or what it is made of — things the words can carry.\n"
    "5. `back` is still the answer in words, because the card is still a card: a learner who "
    "turns it over must find the answer there too.\n"
    "Leave `options` empty for a card that is genuinely open — one that asks the learner to "
    "recall rather than to recognise.\n"
    "\n"
    "A LAST CHECK BEFORE YOU ADD TILES. A deck is flashcards, not a quiz, and tiles are the "
    "exception for children who cannot yet read — not the house style. Most cards in a KS1 deck "
    "still have none. If you find yourself writing 'Which … is this?', 'Which of these …?' or a "
    "card whose three pictures are the same glyph, you have written a quiz question: turn it "
    "back into a card with a front to think about and an answer to turn over (#1118).\n"
)

VISUAL_RULES = (
    "Some cards ask the learner to look at something: to count objects, to compare two groups, "
    "to read a number line, to see a fraction. Those cards are unanswerable unless the picture "
    "is there, so:\n"
    "1. If the front asks the learner to see, count or compare something, you MUST fill in "
    "`visual`. If you cannot, rewrite the front so it is fully answerable from the words alone — "
    "never ship a card that refers to a picture that does not exist.\n"
    "2. A card about a **shape** should almost always carry one. 'Which shape has a flat base "
    "and a pointed top?' is far better with a cone, a cube, a sphere and a cylinder drawn than "
    "without it, and 'name this shape' needs the shape. Use `renderType: shapes`, and leave "
    "`shapeLabels` empty whenever naming the shape is what the card is asking for — writing the "
    "names under them answers it.\n"
    "3. Give the numbers, never artwork. The browser draws exactly what you say, so an exact\n"
    "quantity is never left to an image.\n"
    "The kinds you can ask for, and what each one needs:\n"
    "- `counting_objects` \u2014 `object`, `count`, `columns`. Things to tally.\n"
    "- `compare_groups` \u2014 `groupLabels` and `groupCounts`. Two to four groups side by side.\n"
    "- `array` \u2014 `rows`, `columns`. What '3 lots of 4' looks like before it is a sum.\n"
    "- `place_value` \u2014 `tens`, `ones`. The tens rods and ones cubes on a Key Stage 1 table.\n"
    "- `number_line` \u2014 `lineFrom`, `lineTo`, `lineStart`, `lineStep`, `lineOperator`.\n"
    "- `fraction_bar` \u2014 `parts`, `shaded`, and `of` for a quantity.\n"
    "- `fraction_shape` \u2014 `parts`, `shaded`; a circle unless you set `shapes` to "
    "['rectangle'].\n"
    "- `shapes` \u2014 one to four of circle, square, rectangle, triangle, pentagon, hexagon, "
    "octagon, oval, rhombus, cube, cuboid, cone, cylinder, sphere, pyramid, with optional "
    "`shapeLabels`.\n"
    "- `clock` \u2014 `hour` (0-12) and `minute`. An analogue face to read.\n"
    "- `angle` \u2014 `degrees`. Two arms and the arc between them, to judge by eye.\n"
    "- `bar_chart` \u2014 `groupLabels` and `groupCounts`. Data to read off.\n"
    "4. Work the back out from the picture and check it. For `counting_objects` the back is the "
    "count written as a bare numeral ('8', not 'eight stars'). For `compare_groups` the back is "
    "the group label exactly as `groupLabels` spells it, and the front must say plainly whether "
    "it wants more or fewer.\n"
    "5. Nothing decorative. Every object drawn is an object to be counted.\n"
    "6. Leave `visual` empty for a card that is complete in words. Most are, and an unnecessary "
    "picture is clutter."
)

_BAND_NOTES: dict[Band, str] = {
    "foundation": "Keep every card to a single fact, term or step.",
    "mixed": "Mostly facts and terms, with a few that ask the learner to apply one.",
    "higher": "Favour the connections and the exceptions — the cards that separate a grade.",
}

_STYLE_NOTES: dict[Style, str] = {
    "mixed": "A spread: key terms, facts, and one or two that ask why.",
    "definitions": "Key terms on the front, their meaning on the back.",
    "recall": "Questions a teacher would ask across the room, answered in a few words.",
    "formulae": "The formula or rule on the back, what it is for on the front.",
    "vocabulary": "A word on the front, its meaning or translation on the back.",
}

#: What "age-appropriate" means per key stage, in the terms a card is actually written in.
STAGE_NOTES: dict[str, str] = {
    "EYFS": "naming and counting, two or three words a side, things a child can picture",
    "KS1": "numbers to 20, one short sentence, concrete objects",
    "KS2": "familiar contexts, whole numbers and simple fractions, plain words",
    "KS3": "the subject's own vocabulary, introduced rather than assumed",
    "KS4": "GCSE terms and definitions, in the words a mark scheme would accept",
    "KS5": "A-level precision, including the conditions and the exceptions",
}


def stage_note(key_stage: str) -> str:
    """The note for this key stage, falling back to KS3 for anything unrecognised."""
    cleaned = key_stage.upper().replace(" ", "").replace("-", "")
    if cleaned.startswith("GCSE"):
        cleaned = "KS4"
    if cleaned.startswith("ALEVEL"):
        cleaned = "KS5"
    return STAGE_NOTES.get(cleaned, STAGE_NOTES["KS3"])


def early_years(key_stage: str) -> bool:
    """KS1 and below: learners who may not yet read fluently (#1022).

    The picture-tile rules are added only for these. A GCSE learner revising does not want three
    buttons with emoji on them; they want the card.
    """
    cleaned = key_stage.upper().replace(" ", "").replace("-", "")
    return cleaned.startswith(("KS1", "EYFS", "RECEPTION", "NURSERY", "EARLYYEARS"))


def deck_prompt(
    *,
    count: int,
    topic: str,
    unit: str,
    subject: str,
    key_stage: str,
    year_group: str,
    band: Band,
    style: Style,
    avoid: list[str],
) -> str:
    """The user half of the call.

    The subject matter is the topic when there is one, and the whole unit when there is not
    (#1020): a learner who asked for "fractions" rather than "ordering fractions" gets a deck
    across the unit, which is a different brief and has to be said differently.
    """
    whole_unit = not topic.strip()

    lines = [
        f"Write {count} revision flashcards on {'one unit' if whole_unit else 'one topic'}.",
        f"Key stage: {key_stage}" + (f", year group: {year_group}" if year_group else ""),
        f"Subject: {subject}",
    ]
    if unit:
        lines.append(f"Unit: {unit}")
    if not whole_unit:
        lines.append(f"Topic: {topic}")
    lines += [
        f"Difficulty: {band} — {_BAND_NOTES[band]}",
        f"Deck style: {style} — {_STYLE_NOTES[style]}",
        f"Pitch it for {key_stage}: {stage_note(key_stage)}.",
        (
            "Spread the deck across the whole unit rather than dwelling on one topic in it: a "
            "unit deck that only covers its first idea is the wrong deck."
            if whole_unit
            else "Stay on this topic, and cover it rather than circling one corner of it: a deck "
            "of twelve cards on the same idea said twelve ways teaches nothing."
        ),
        "Give each card a unique `id` (c1, c2, …) and a `difficulty` of foundation or higher.",
        VISUAL_RULES,
    ]
    # Picture tiles are for children who are still learning to read (#1022). A GCSE learner
    # revising does not want three buttons; they want the card.
    if early_years(key_stage):
        lines.append(TILE_RULES)
    if avoid:
        lines.append(
            f"This {'unit' if whole_unit else 'topic'} already has cards with these fronts — "
            "write different ones:\n"
            + "\n".join(f"- {front}" for front in avoid[:30])
        )
    return "\n\n".join(lines)


__all__ = [
    "NAME",
    "STAGE_NOTES",
    "SYSTEM",
    "TILE_RULES",
    "VERSION",
    "VISUAL_RULES",
    "deck_prompt",
    "stage_note",
]
