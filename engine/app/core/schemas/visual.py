"""The picture a question or a card is about, as data rather than artwork — and the checks on it.

A question like *"How many stars can you see?"* is unanswerable without the stars. Until now the
model could write it anyway: nothing in the contract carried a picture, so the question shipped
with four numbers and nothing to count, and the learner guessed. Three of those reached a live
quiz (#911).

Shared rather than owned by one tool: a flashcard front can promise a picture exactly as a quiz
stem can, and the fix is the same either way. ``skill_quest_quiz`` adds the checks that only make
sense for multiple choice; everything general lives here.

The fix is the one the brief asks for: **separate what the question tests from how it is drawn.**
The model says there are eight stars in a grid four across; the browser draws exactly eight stars.
No image model is asked to produce an exact quantity, because no image model can be held to one.

That split is also what makes the checks below possible. Because the count is a number we hold, we
can re-derive the answer from it and refuse any question whose key disagrees — the brief's rule 3,
*calculate the correct answer from the data, not from the AI's answer letter*. A quiz is marked
automatically and the learner never gets to argue, so a question that cannot be verified is
dropped rather than shown.
"""

from __future__ import annotations

import re
from typing import Literal

from pydantic import Field

from app.core.pipeline import Finding
from app.core.schemas.question import CamelModel

#: How the browser draws it. Each one is a shape `client/src/features/quiz` can render exactly,
#: from the numbers here alone — adding to this list means adding a renderer there in the same
#: change, or the question becomes unanswerable in a new way.
RenderType = Literal[
    "counting_objects",
    "compare_groups",
    "number_line",
    "fraction_bar",
    "shapes",
    "clock",
    "array",
    "bar_chart",
    "place_value",
    "angle",
    "fraction_shape",
]

#: The things that can be drawn. A closed list: the renderer has a path for each, and "unicorn"
#: would arrive as an empty box in front of a five-year-old.
VisualObject = Literal[
    "star",
    "circle",
    "square",
    "triangle",
    "apple",
    "counter",
    "heart",
    "flower",
]

#: The shapes a card or a question can ask about, 2-D and 3-D.
#:
#: Closed, like `VisualObject`, and for the same reason: the renderer has a path for each, and a
#: name it does not know would arrive as an empty box in front of the learner. Spelled the way a
#: UK primary classroom spells them, because that is what the card will say.
VisualShape = Literal[
    "circle",
    "square",
    "rectangle",
    "triangle",
    "pentagon",
    "hexagon",
    "octagon",
    "oval",
    "rhombus",
    "cube",
    "cuboid",
    "cone",
    "cylinder",
    "sphere",
    "pyramid",
]

#: Four shapes side by side is a comparison; more is a chart.
MAX_SHAPES = 4

#: More than this stops being countable and becomes a wall of shapes.
MAX_COUNT = 20
#: Fewer than two groups is not a comparison.
MIN_GROUPS = 2
MAX_GROUPS = 4


class QuestionVisual(CamelModel):
    """What to draw beside the stem. Flat on purpose.

    Every field is a scalar or a list of scalars, like the rest of the question contract: a list
    of objects nested inside a list of questions is the shape Gemini's structured output
    reliably fails on, so two parallel lists carry the groups instead.
    """

    render_type: RenderType
    object: VisualObject = "circle"
    #: counting_objects: how many to draw. The answer is checked against this.
    count: int = 0
    #: counting_objects: how many per row, so "4 across" reads as a grid and not a line.
    columns: int = 5
    #: compare_groups: the group names, exactly as the options say them ("Group A", "Group B").
    #:
    #: No `max_length` on either list: this model is part of a structured-output response schema,
    #: and Gemini refuses one carrying `maxItems` — the call comes back 400 with nothing to say
    #: which field did it. The count is bounded in `check_groups` instead.
    group_labels: list[str] = Field(default_factory=list)
    #: compare_groups: how many are in each group, in the same order as `groupLabels`.
    group_counts: list[int] = Field(default_factory=list)
    #: number_line: the line itself, and the jump drawn on it.
    line_from: int = 0
    line_to: int = 20
    line_start: int = 0
    line_step: int = 0
    line_operator: Literal["+", "-"] = "+"
    #: fraction_bar: the bar in `parts` equal parts with `shaded` filled, optionally of a quantity.
    parts: int = 0
    shaded: int = 0
    of: int = 0
    #: shapes: the shapes to draw, left to right. One to name it, several to compare them.
    shapes: list[VisualShape] = Field(default_factory=list)
    #: shapes: what to write under each, in the same order. Leave empty to draw them unlabelled —
    #: which is the point when the card is asking the learner to name one.
    shape_labels: list[str] = Field(default_factory=list)
    #: clock: the time on an analogue face. 12-hour, because that is the face being read.
    hour: int = 0
    minute: int = 0
    #: array: `rows` of `columns` objects — what "3 lots of 4" looks like before it is a sum.
    rows: int = 0
    #: place_value: tens rods and ones cubes, the blocks a KS1 room has on the table.
    tens: int = 0
    ones: int = 0
    #: angle: the angle to draw, in degrees, for "is this acute, right or obtuse?"
    degrees: int = 0


#: Stems that promise the learner something to look at. If one of these matches and no visual
#: arrived, the question is impossible as written — rule 1 of the brief's validation list.
#:
#: Written to match the way the questions that actually broke were phrased ("How many stars can
#: you see?", "Which picture shows exactly 6 circles?", "Which group has fewer items?") plus the
#: near neighbours of each. It is deliberately broad: a false positive costs one question out of a
#: batch of ten, a false negative costs a child staring at four numbers and no stars.
_DEMANDS_VISUAL = re.compile(
    r"""
    \b(?:
        how\s+many\s+.{0,40}?\b(?:can\s+you\s+see|do\s+you\s+see|are\s+shown)
      # "How many apples are there?" needs a picture; "How many days are there in a week?" does
      # not, and the difference is the phrase that follows. A question that says where to look
      # has told the learner everything they need.
      | how\s+many\s+.{0,40}?\bare\s+there\b(?!\s+(?:in|on|at|per|during|between|from)\b)
      | which\s+(?:picture|image|diagram|group|set|box|row|shape)\b
      | (?:in|from)\s+the\s+(?:picture|image|diagram|box|grid)\b
      | (?:look\s+at|count)\s+the\b
      | shown\s+(?:below|above|here)
      | (?:picture|diagram|image)\s+(?:below|above)
      | \bpictured\b
    )
    """,
    re.IGNORECASE | re.VERBOSE,
)

#: A thing pointed at — "**this** shape", "**this** clock" — with nothing to point at.
#:
#: The subtlest way a question goes unanswerable, and the one the first version missed: nothing
#: here says "look" or "see", so the patterns above let "Name this 3D shape." straight through
#: onto a card with no shape on it.
_DEICTIC = re.compile(
    r"""
    \b(?:this|these)\s+(?:\d\s*-?\s*d\s+)?
    (?:shapes?|solids?|figures?|diagrams?|graphs?|charts?|clocks?|angles?|pictures?|images?|
       objects?|patterns?|arrays?|models?|number\s+lines?|bars?|fractions?|
       coins?|notes?|animals?|plants?|leaves|leaf|insects?|birds?|flags?|instruments?|
       tools?|signs?|symbols?)\b
    """,
    re.IGNORECASE | re.VERBOSE,
)

#: The deictic with nothing after it: "Which coin is **this**?", "What is this?"
#:
#: `_DEICTIC` wants a noun after the pointing word, so a sentence that points at the end slipped
#: past it entirely — which is how a KS1 deck shipped "Which coin is this?" over three coloured
#: dots, with no coin anywhere on the card (#1118). The noun is in front of the verb here, so
#: there is nothing to match on the right.
#:
#: Narrow on purpose: only where the pointing word ends the question. "Is this true?" and "What
#: is this called in French?" are not asking the learner to look at anything, and both keep a
#: word after `this`.
_TRAILING_DEICTIC = re.compile(
    r"""
    \b(?:
        (?:what|which|who)\b[^?.]{0,40}?\b(?:is|are)\s+(?:this|these)\s*[?.]
      | ^\s*(?:what|which)\s+(?:is|are)\s+(?:this|these)\s*[?.]
    )
    """,
    re.IGNORECASE | re.VERBOSE,
)

#: What makes a deictic reference a demand rather than a description.
#:
#: "Name this 3D shape." and "How many faces does this shape have?" point at something that has
#: to be on the screen. "This shape has two circular faces and one curved surface." points at
#: nothing — it *is* the description, and the learner answers from the words. The difference is
#: whether the sentence asks or tells, so: an imperative opening, or a question mark.
_ASKS = re.compile(
    r"^\s*(?:name|identify|draw|label|count|measure|read|describe|write)\b", re.IGNORECASE
)

#: "Which group has **fewer** items?" — which end of the comparison the question wants.
_FEWER = re.compile(r"\b(fewer|fewest|least|smallest|less|lowest)\b", re.IGNORECASE)
_MORE = re.compile(r"\b(more|most|greatest|largest|biggest|highest)\b", re.IGNORECASE)


def demands_visual(stem: str) -> bool:
    """Does this question promise the learner a picture?

    Two ways it can. The loud one says so — "can you see", "which picture", "shown below". The
    quiet one just points: "Name **this** 3D shape." That one slipped a whole deck of shape cards
    past the first version of this check, so it is tested for separately and only counts when the
    sentence is asking rather than describing.
    """
    text = stem or ""
    if _DEMANDS_VISUAL.search(text) or _TRAILING_DEICTIC.search(text):
        return True
    return bool(_DEICTIC.search(text)) and ("?" in text or bool(_ASKS.match(text)))


def _as_int(text: str) -> int | None:
    """The number an option says, or None. Options are written as bare numerals for counts."""
    match = re.fullmatch(r"\s*(\d{1,3})\s*", text or "")
    return int(match.group(1)) if match else None


def _finding(ref: str, code: str, message: str) -> Finding:
    return Finding(
        severity="blocking",
        code=code,
        message=message,
        item_ref=ref,
        validator="visual",
    )


def check_counting(ref: str, visual: QuestionVisual, correct: str) -> list[Finding]:
    """The count we will draw must be the answer we mark as right."""
    if not 1 <= visual.count <= MAX_COUNT:
        return [_finding(ref, "VISUAL_EMPTY", "a counting picture needs something to count")]
    said = _as_int(correct)
    if said is None:
        return [
            _finding(
                ref,
                "VISUAL_ANSWER_NOT_A_NUMBER",
                "a counting question is answered with a number",
            )
        ]
    if said != visual.count:
        return [
            _finding(
                ref,
                "VISUAL_ANSWER_MISMATCH",
                f"the picture shows {visual.count} but the answer says {said}",
            )
        ]
    return []


def check_shapes(ref: str, visual: QuestionVisual) -> list[Finding]:
    """A row of shapes has to have shapes in it, and any labels have to line up.

    Nothing here checks the *answer*: unlike a count, which is a number we hold, "which of these
    has a flat base and a pointed top" is answered from the picture by looking, and the shape
    names are the model's to get right. What we can refuse is a drawing that is empty, too
    crowded to compare, or labelled half way.
    """
    shapes = visual.shapes
    if not shapes:
        return [_finding(ref, "VISUAL_EMPTY", "a shape picture needs at least one shape")]
    if len(shapes) > MAX_SHAPES:
        return [_finding(ref, "VISUAL_TOO_MANY", f"{MAX_SHAPES} shapes at once is already a lot")]
    labels = [label for label in visual.shape_labels if label.strip()]
    if labels and len(labels) != len(shapes):
        return [_finding(ref, "VISUAL_LABELS_MISMATCH", "label every shape or none of them")]
    return []


def check_clock(ref: str, visual: QuestionVisual) -> list[Finding]:
    """A clock face has to show a real time."""
    if not 0 <= visual.hour <= 12:
        return [_finding(ref, "VISUAL_BAD_TIME", "an analogue face shows hours 0 to 12")]
    if not 0 <= visual.minute <= 59:
        return [_finding(ref, "VISUAL_BAD_TIME", "minutes run 0 to 59")]
    return []


def check_array(ref: str, visual: QuestionVisual) -> list[Finding]:
    """An array is rows of something; both sides have to be there and countable."""
    if not 1 <= visual.rows <= 10 or not 1 <= visual.columns <= 10:
        return [_finding(ref, "VISUAL_EMPTY", "an array needs 1 to 10 rows and columns")]
    return []


def check_place_value(ref: str, visual: QuestionVisual) -> list[Finding]:
    """Tens and ones, within what a table of blocks can actually show."""
    if visual.tens == 0 and visual.ones == 0:
        return [_finding(ref, "VISUAL_EMPTY", "place value needs some tens or some ones")]
    if not 0 <= visual.tens <= 9 or not 0 <= visual.ones <= 9:
        return [_finding(ref, "VISUAL_BAD_PLACE_VALUE", "tens and ones each run 0 to 9")]
    return []


def check_angle(ref: str, visual: QuestionVisual) -> list[Finding]:
    """An angle worth drawing, and one the arms can actually be drawn at."""
    if not 1 <= visual.degrees <= 359:
        return [_finding(ref, "VISUAL_BAD_ANGLE", "an angle to read is between 1 and 359 degrees")]
    return []


def check_fraction(ref: str, visual: QuestionVisual) -> list[Finding]:
    """Equal parts, some of them shaded, and not more shaded than there are."""
    if not 2 <= visual.parts <= 12:
        return [_finding(ref, "VISUAL_EMPTY", "a fraction picture needs 2 to 12 equal parts")]
    if not 0 <= visual.shaded <= visual.parts:
        return [_finding(ref, "VISUAL_BAD_FRACTION", "more shaded than there are parts")]
    return []


def check_bars(ref: str, visual: QuestionVisual) -> list[Finding]:
    """A bar chart is labels and heights, the same number of each."""
    labels = [label for label in visual.group_labels if label.strip()]
    counts = visual.group_counts
    if len(labels) < 2 or len(labels) != len(counts):
        return [_finding(ref, "VISUAL_GROUPS_MALFORMED", "every bar needs a label and a height")]
    if any(count < 0 for count in counts):
        return [_finding(ref, "VISUAL_BAD_CHART", "a bar cannot be shorter than nothing")]
    return []


#: The check for each kind, so a tool adds a render type by adding a row here and a renderer in
#: the browser — not by growing an if-chain in two services.
CHECKS: dict[str, object] = {
    "clock": check_clock,
    "array": check_array,
    "place_value": check_place_value,
    "angle": check_angle,
    "fraction_shape": check_fraction,
    "bar_chart": check_bars,
    "shapes": check_shapes,
}


def check_simple(ref: str, visual: QuestionVisual) -> list[Finding]:
    """Run whichever of the above fits this visual, or none if it has its own checker."""
    check = CHECKS.get(visual.render_type)
    return check(ref, visual) if check else []  # type: ignore[operator]


def check_groups(ref: str, stem: str, visual: QuestionVisual, correct: str) -> list[Finding]:
    """Work out which group really is the smaller one, and insist the key agrees."""
    labels = [label.strip() for label in visual.group_labels]
    counts = visual.group_counts
    if len(labels) != len(counts) or not MIN_GROUPS <= len(labels) <= MAX_GROUPS:
        return [_finding(ref, "VISUAL_GROUPS_MALFORMED", "each group needs a label and a count")]
    if len({label.casefold() for label in labels}) != len(labels):
        return [_finding(ref, "VISUAL_GROUPS_MALFORMED", "two groups share a label")]
    if any(not 1 <= count <= MAX_COUNT for count in counts):
        return [_finding(ref, "VISUAL_EMPTY", "every group needs something in it")]

    wants_fewer = bool(_FEWER.search(stem))
    wants_more = bool(_MORE.search(stem))
    if wants_fewer == wants_more:
        # Neither asked for, or both: we cannot derive the answer, so we cannot vouch for it.
        return [
            _finding(
                ref, "VISUAL_COMPARISON_UNCLEAR", "the question does not ask for more or fewer"
            )
        ]

    target = min(counts) if wants_fewer else max(counts)
    if counts.count(target) != 1:
        return [_finding(ref, "VISUAL_TIE", "two groups tie, so there is no single right answer")]

    winner = labels[counts.index(target)]
    if winner.casefold() != correct.strip().casefold():
        return [
            _finding(
                ref,
                "VISUAL_ANSWER_MISMATCH",
                f"the picture makes {winner} right but the answer says {correct.strip()}",
            )
        ]
    return []


__all__ = [
    "MAX_COUNT",
    "MAX_GROUPS",
    "MAX_SHAPES",
    "MIN_GROUPS",
    "QuestionVisual",
    "RenderType",
    "VisualObject",
    "VisualShape",
    "check_angle",
    "check_array",
    "check_bars",
    "check_clock",
    "check_counting",
    "check_fraction",
    "check_groups",
    "check_place_value",
    "check_shapes",
    "check_simple",
    "demands_visual",
]
