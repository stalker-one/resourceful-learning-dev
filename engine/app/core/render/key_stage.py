"""What a worksheet should look like for the age it is for (#192).

A Year 2 sheet and a GCSE sheet are not the same document in two colours: the type is bigger, the
page holds fewer questions, the pictures do more of the work, the answer space is a box rather
than a ruled line, and the instructions are half as long. Those differences are written down once
here — as data, not as five stylesheets — so the renderer, the generator's prompt and the
template builder (#200) all read the same numbers.

The table is the client's (``docs/design/2026-09-24-client/key-stage-matrix.jpg``):

| | KS1 | KS2 | KS3 | GCSE | A Level |
|---|---|---|---|---|---|
| Feel | Playful | Engaging | Modern | Exam-focused | Academic |
| Font | 16-20pt | 13-16pt | 11-13pt | 10.5-12pt | 10-11pt |
| Questions/page | 4-7 | 6-10 | 8-12 | 8-15 | 5-10 |
| Visuals | Heavy | Moderate | Selective | Functional | Only when needed |
| Writing space | Large | Generous | Medium | Based on marks | Based on marks |
| Instructions | Very short | Simple | Concise | Exam terminology | Academic |
| Challenge | Star | Star challenge | Stretch | Exam challenge | Extension |
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

Visuals = Literal["heavy", "moderate", "selective", "functional", "minimal"]
AnswerSpace = Literal["box-large", "box-generous", "lines-medium", "by-marks"]
SectionStyle = Literal["numbered-panels", "lettered", "lettered-exam"]

KEY_STAGES: tuple[str, ...] = ("EYFS", "KS1", "KS2", "KS3", "KS4", "KS5")


"""
The border a tinted panel wears now that it is not filled (#593).

The palette is the same five colours every key stage already lists in ``panel_tints``; this is
each one taken to a strength that reads as a line on white paper rather than as a wash behind
text. Keeping it as a lookup means a key stage still writes its colours down once, and a palette
entry nobody has mapped falls back to the ordinary border rather than disappearing.
"""
_EDGES: dict[str, str] = {
    "#eff6ff": "#2f6bb3",  # blue
    "#fef9e7": "#b8860b",  # amber
    "#eefaf2": "#2f8f66",  # green
    "#f7f0ff": "#7558c4",  # violet
    "#fdeef2": "#c2557a",  # rose
    "#f8fafc": "#64748b",  # slate, the A Level neutral
}


def edge_for(tint: str) -> str:
    """The border colour for a panel tint, or the neutral border when it is not in the palette."""
    return _EDGES.get(tint.strip().lower(), "#cbd5e1")


def number(value: float) -> str:
    """``14.5`` stays 14.5, ``13.0`` prints as 13: a template's override reads like a token."""
    return f"{value:g}"


#: Section ids, which are also the badge letters a sheet prints. A key stage plans at most
#: five; a school arranging its own blocks may place more (#263), so there are twelve.
SECTION_IDS = "ABCDEFGHIJKL"


@dataclass(frozen=True, slots=True)
class SectionTemplate:
    """One section of the sheet: what it is called, what goes in it, what a question is worth.

    The names are the client's (#193-#197): a KS2 sheet opens with *Quick Start* and a GCSE one
    with *Retrieval*. ``share`` is that section's slice of the questions once the challenge has
    been set aside; a short sheet simply uses fewer sections rather than one question each.
    """

    title: str
    brief: str
    marks_each: int
    share: float = 0.0
    challenge: bool = False


@dataclass(frozen=True, slots=True)
class KeyStageTokens:
    """Everything that changes between a KS1 sheet and an A Level one."""

    key_stage: str
    label: str
    feel: str

    # Type: the body size drives everything else on the page.
    body_pt: float
    heading_pt: float
    section_pt: float
    small_pt: float
    line_height: float

    # Density.
    questions_per_page: tuple[int, int]
    section_gap_mm: float
    question_gap_mm: float

    # Pictures and answer space.
    visuals: Visuals
    answer_space: AnswerSpace
    answer_box_mm: float
    answer_lines_per_mark: float

    # Voice and furniture.
    instruction_words: int
    instruction_tone: str
    challenge_label: str
    section_style: SectionStyle
    show_marks: bool
    show_self_check: bool
    show_mascot: bool

    # The printed sheet itself (#193-#197).
    section_plan: tuple[SectionTemplate, ...]
    self_check_labels: tuple[str, str, str]
    columns: int = 2
    show_objective: bool = True
    show_meta_strip: bool = False
    show_key_skills: bool = False
    show_next_steps: bool = False
    show_well_done: bool = False
    panel_tints: tuple[str, ...] = field(default=())

    @property
    def is_primary(self) -> bool:
        return self.key_stage in {"EYFS", "KS1", "KS2"}

    def css_variables(self) -> dict[str, str]:
        """The custom properties the print stylesheet reads. One place, one source of truth."""
        variables = {
            "--ks-body": f"{number(self.body_pt)}pt",
            "--ks-heading": f"{number(self.heading_pt)}pt",
            "--ks-section": f"{number(self.section_pt)}pt",
            "--ks-small": f"{number(self.small_pt)}pt",
            "--ks-line-height": number(self.line_height),
            "--ks-section-gap": f"{number(self.section_gap_mm)}mm",
            "--ks-question-gap": f"{number(self.question_gap_mm)}mm",
            "--ks-answer-box": f"{number(self.answer_box_mm)}mm",
            "--ks-columns": f"{self.columns}",
        }
        # Section panels are coloured from the key stage's own palette, by position on the page.
        for index, tint in enumerate(self.panel_tints):
            variables[f"--ks-tint-{index}"] = tint
            variables[f"--ks-edge-{index}"] = edge_for(tint)
        return variables

    def css(self) -> str:
        """Those properties as a ``:root`` block for the document's ``<style>``."""
        body = " ".join(f"{name}: {value};" for name, value in self.css_variables().items())
        return f":root {{ {body} }}"

    def answer_height_mm(self, marks: int = 1) -> float:
        """How much room an answer gets — a box at primary, ruled lines by marks at GCSE."""
        if self.answer_space == "by-marks":
            return max(1, marks) * self.answer_lines_per_mark * 7.0
        return self.answer_box_mm

    @property
    def maths_pt(self) -> float:
        """Typeset maths at the size of the text around it: a KS1 sum is not 10pt notation."""
        return round(self.body_pt * 1.33, 1)

    @property
    def badge(self) -> str:
        """``number`` for the coloured panels of a primary sheet, ``letter`` for A-D above it."""
        return "number" if self.section_style == "numbered-panels" else "letter"

    def tint(self, index: int) -> str:
        """The panel colour for the section at ``index``; empty when the sheet is plain."""
        return self.panel_tints[index % len(self.panel_tints)] if self.panel_tints else ""

    def target_questions(self, pages: int = 1) -> int:
        """The middle of the range for this key stage, which is what a plan should aim at."""
        low, high = self.questions_per_page
        return max(1, round((low + high) / 2) * max(1, pages))


_TOKENS: dict[str, KeyStageTokens] = {
    "EYFS": KeyStageTokens(
        key_stage="EYFS",
        label="Early Years",
        feel="Playful",
        body_pt=20,
        heading_pt=30,
        section_pt=17,
        small_pt=13,
        line_height=1.7,
        questions_per_page=(3, 5),
        section_gap_mm=6,
        question_gap_mm=7,
        visuals="heavy",
        answer_space="box-large",
        answer_box_mm=22,
        answer_lines_per_mark=1.6,
        instruction_words=6,
        instruction_tone="One short line a grown-up can read aloud",
        challenge_label="Have a go",
        section_style="numbered-panels",
        show_marks=False,
        show_self_check=True,
        show_mascot=True,
        section_plan=(
            SectionTemplate(
                "Let's count", "counting and matching with a picture for every question", 1, 0.5
            ),
            SectionTemplate("Let's try", "one-step questions with a picture to help", 1, 0.5),
            SectionTemplate("Have a go", "one slightly harder question", 1, challenge=True),
        ),
        self_check_labels=("Easy", "Just right", "Tricky"),
        columns=2,
        show_objective=False,
        show_well_done=True,
        panel_tints=("#eff6ff", "#fef9e7", "#eefaf2", "#f7f0ff", "#fdeef2"),
    ),
    "KS1": KeyStageTokens(
        key_stage="KS1",
        label="KS1",
        feel="Playful",
        body_pt=18,
        heading_pt=28,
        section_pt=16,
        small_pt=12,
        line_height=1.6,
        questions_per_page=(4, 7),
        section_gap_mm=5.5,
        question_gap_mm=6,
        visuals="heavy",
        answer_space="box-large",
        answer_box_mm=20,
        answer_lines_per_mark=1.5,
        instruction_words=8,
        instruction_tone="Very short — one line, everyday words",
        challenge_label="Star challenge",
        section_style="numbered-panels",
        show_marks=False,
        show_self_check=True,
        show_mascot=True,
        section_plan=(
            SectionTemplate("Let's practise", "number sentences to complete in the box", 1, 0.4),
            SectionTemplate("Picture problems", "count the pictures and write the total", 1, 0.3),
            SectionTemplate("Word problems", "a one-sentence story with a picture to help", 1, 0.3),
            SectionTemplate("Challenge", "one harder question of the same kind", 1, challenge=True),
        ),
        self_check_labels=("Easy", "Just right", "Tricky"),
        columns=2,
        show_objective=False,
        show_well_done=True,
        panel_tints=("#eff6ff", "#fef9e7", "#eefaf2", "#f7f0ff", "#fdeef2"),
    ),
    "KS2": KeyStageTokens(
        key_stage="KS2",
        label="KS2",
        feel="Engaging",
        body_pt=14.5,
        heading_pt=24,
        section_pt=14,
        small_pt=10.5,
        line_height=1.5,
        questions_per_page=(6, 10),
        section_gap_mm=5,
        question_gap_mm=5,
        visuals="moderate",
        answer_space="box-generous",
        answer_box_mm=15,
        answer_lines_per_mark=1.3,
        instruction_words=14,
        instruction_tone="Simple — one sentence, no exam language",
        challenge_label="Star challenge",
        section_style="numbered-panels",
        show_marks=True,
        show_self_check=True,
        show_mascot=True,
        section_plan=(
            SectionTemplate("Quick Start", "recall and missing numbers, one mark each", 1, 0.3),
            SectionTemplate("Practise", "straight practice of the objective", 1, 0.3),
            SectionTemplate("Use It", "read a diagram and write the answer", 2, 0.2),
            SectionTemplate("Problem Solving", "a worded problem, show the working", 2, 0.2),
            SectionTemplate("Challenge", "one stretching question, 3 marks", 3, challenge=True),
        ),
        self_check_labels=("Easy", "Just right", "Challenging"),
        columns=2,
        show_well_done=True,
        panel_tints=("#eff6ff", "#eefaf2", "#fef9e7", "#fdeef2", "#f7f0ff"),
    ),
    "KS3": KeyStageTokens(
        key_stage="KS3",
        label="KS3",
        feel="Modern",
        body_pt=12,
        heading_pt=21,
        section_pt=12.5,
        small_pt=9.5,
        line_height=1.45,
        questions_per_page=(8, 12),
        section_gap_mm=5,
        question_gap_mm=4,
        visuals="selective",
        answer_space="lines-medium",
        answer_box_mm=9,
        answer_lines_per_mark=1.1,
        instruction_words=20,
        instruction_tone="Concise — the instruction, nothing round it",
        challenge_label="Stretch",
        section_style="lettered",
        show_marks=True,
        show_self_check=True,
        show_mascot=False,
        section_plan=(
            SectionTemplate("Recall", "short answers that check the facts", 1, 0.3),
            SectionTemplate("Apply", "use the method on a new question", 2, 0.3),
            SectionTemplate("Interpret", "read a graph, table or diagram", 2, 0.2),
            SectionTemplate("Think", "a real-life context, explain the answer", 2, 0.2),
            SectionTemplate("Challenge", "one stretching question, 3 marks", 3, challenge=True),
        ),
        self_check_labels=("Easy", "Just right", "Challenging"),
        columns=2,
        show_meta_strip=True,
        panel_tints=("#eff6ff", "#eefaf2", "#f7f0ff", "#fef9e7"),
    ),
    "KS4": KeyStageTokens(
        key_stage="KS4",
        label="GCSE",
        feel="Exam-focused",
        body_pt=11,
        heading_pt=19,
        section_pt=11.5,
        small_pt=9,
        line_height=1.4,
        questions_per_page=(8, 15),
        section_gap_mm=4.5,
        question_gap_mm=3.5,
        visuals="functional",
        answer_space="by-marks",
        answer_box_mm=8,
        answer_lines_per_mark=1.0,
        instruction_words=26,
        instruction_tone="Exam command words: state, explain, show that, calculate",
        challenge_label="Exam challenge",
        section_style="lettered-exam",
        show_marks=True,
        show_self_check=True,
        show_mascot=False,
        section_plan=(
            SectionTemplate("Retrieval", "one-mark recall using exam command words", 1, 0.25),
            SectionTemplate("Core Practice", "the method itself, two marks each", 2, 0.35),
            SectionTemplate(
                "Exam Practice", "structured exam-style parts, show that / hence", 3, 0.4
            ),
            SectionTemplate(
                "Challenge", "a harder question to push understanding, 3 marks", 3, challenge=True
            ),
        ),
        self_check_labels=("Confident", "Getting there", "Need to revisit"),
        columns=2,
        show_meta_strip=True,
        show_key_skills=True,
        show_next_steps=True,
        panel_tints=("#eff6ff", "#eefaf2", "#f7f0ff", "#fdeef2"),
    ),
    "KS5": KeyStageTokens(
        key_stage="KS5",
        label="A Level",
        feel="Academic",
        body_pt=10.5,
        heading_pt=18,
        section_pt=11,
        small_pt=8.5,
        line_height=1.4,
        questions_per_page=(5, 10),
        section_gap_mm=4.5,
        question_gap_mm=4,
        visuals="minimal",
        answer_space="by-marks",
        answer_box_mm=9,
        answer_lines_per_mark=1.4,
        instruction_words=32,
        instruction_tone="Academic — precise, assumes the vocabulary",
        challenge_label="Extension",
        section_style="lettered-exam",
        show_marks=True,
        show_self_check=False,
        show_mascot=False,
        section_plan=(
            SectionTemplate(
                "Retrieval", "short recall of the prior knowledge the topic needs", 2, 0.2
            ),
            SectionTemplate("Application", "extended application, full reasoning expected", 4, 0.5),
            SectionTemplate(
                "Synoptic", "links this topic to another part of the specification", 5, 0.3
            ),
            SectionTemplate(
                "Extension",
                "one proof or open question beyond the specification",
                6,
                challenge=True,
            ),
        ),
        self_check_labels=("Confident", "Getting there", "Need to revisit"),
        columns=1,
        show_meta_strip=True,
        show_next_steps=True,
        panel_tints=("#f8fafc", "#eff6ff"),
    ),
}

_ALIASES = {
    "EARLY YEARS": "EYFS",
    "RECEPTION": "EYFS",
    "NURSERY": "EYFS",
    "KEY STAGE 1": "KS1",
    "KEY STAGE 2": "KS2",
    "KEY STAGE 3": "KS3",
    "KEY STAGE 4": "KS4",
    "GCSE": "KS4",
    "KEY STAGE 5": "KS5",
    "A LEVEL": "KS5",
    "A LEVELS": "KS5",
    "ALEVEL": "KS5",
    "SIXTH FORM": "KS5",
}

_YEAR_TO_KEY_STAGE = {
    0: "EYFS",
    1: "KS1",
    2: "KS1",
    3: "KS2",
    4: "KS2",
    5: "KS2",
    6: "KS2",
    7: "KS3",
    8: "KS3",
    9: "KS3",
    10: "KS4",
    11: "KS4",
    12: "KS5",
    13: "KS5",
}


def normalise_key_stage(value: str | None) -> str:
    """`ks3`, `Key Stage 3`, `GCSE`, `A Level` → the canonical code. Unknown falls back to KS3."""
    text = str(value or "").strip().upper().replace("-", " ")
    compact = text.replace(" ", "")
    if compact in KEY_STAGES:
        return compact
    if text in _ALIASES:
        return _ALIASES[text]
    if compact in {alias.replace(" ", "") for alias in _ALIASES}:
        return next(code for alias, code in _ALIASES.items() if alias.replace(" ", "") == compact)
    return "KS3"


def key_stage_for_year(year_group: str | None) -> str | None:
    """`Year 4` → `KS2`. Returns None when the string names no year."""
    match = re.search(r"(\d{1,2})", str(year_group or ""))
    if not match:
        text = str(year_group or "").strip().upper()
        if text in {"RECEPTION", "NURSERY", "EYFS"}:
            return "EYFS"
        if text in {"GCSE"}:
            return "KS4"
        return None
    return _YEAR_TO_KEY_STAGE.get(int(match.group(1)))


def tokens_for(key_stage: str | None, year_group: str | None = None) -> KeyStageTokens:
    """
    The token set for a curriculum position.

    The year group wins when it is given and disagrees with the key stage: a sheet labelled
    "KS4 · Year 9" is a Year 9 sheet, and it is the child in front of it that decides the layout.
    """
    from_year = key_stage_for_year(year_group)
    code = from_year or normalise_key_stage(key_stage)
    return _TOKENS[code]


def all_tokens() -> dict[str, KeyStageTokens]:
    """Every set, for the template builder (#200) and the golden-file tests."""
    return dict(_TOKENS)


__all__ = [
    "KEY_STAGES",
    "SECTION_IDS",
    "AnswerSpace",
    "KeyStageTokens",
    "SectionStyle",
    "SectionTemplate",
    "Visuals",
    "all_tokens",
    "key_stage_for_year",
    "normalise_key_stage",
    "number",
    "tokens_for",
]
