"""``lesson-studio`` contracts. camelCase on the wire, like every engine tool."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from app.core.schemas.question import CamelModel

Attainment = Literal["working-towards", "mixed", "expected", "greater-depth"]
SuggestionField = Literal["attainment", "need", "prior-learning", "support-group", "pupil"]


class OrganiseClassInput(CamelModel):
    """A teacher's own words about a class, typed or dictated (slide 31b)."""

    notes: str = Field(min_length=3, max_length=4000)
    subject: str = Field(default="", max_length=80)
    year_group: str = Field(default="", max_length=40)
    #: The learning-need chips the page offers; a ``need`` suggestion must be one of these.
    need_options: list[str] = Field(default_factory=list, max_length=40)


class ClassSuggestion(CamelModel):
    """One thing the notes say, for the teacher to tick or leave. ``quote`` is the evidence.

    No length limits here: this is also the model's response schema, and Gemini refuses a schema
    with nested array and string bounds as "too many states". ``service.grounded`` clips instead.
    """

    field: SuggestionField
    value: str
    #: For a support group: how the teacher will support it. For a pupil: what the note says.
    detail: str = ""
    pupil_codes: list[str] = Field(default_factory=list)
    #: The teacher's own words this came from, copied exactly. Anything whose quote is not in the
    #: notes is dropped by ``service.grounded`` — the model may organise, never invent.
    quote: str


class OrganisedClass(CamelModel):
    suggestions: list[ClassSuggestion] = Field(default_factory=list)


# --- Lesson planner (#1237, slides 16-21 and 40) ------------------------------------------------
#
# Inputs carry bounds (they come from the gateway). Outputs carry none: they are also the model's
# response schemas, and Gemini refuses bounded nested schemas. ``planner.py`` clips and checks.

CurriculumKind = Literal["hub", "other"]
Phase = Literal["starter", "main", "plenary"]
Section = Literal["overview", "script", "activities", "resources", "assessment"]
#: How a part is broken into timed chunks (#1269). "" is the default: every 10 minutes for a main
#: part of 20 minutes or more, none otherwise.
Breakdown = Literal["", "none", "every-10", "every-5", "minute"]


class SupportGroupIn(CamelModel):
    name: str = Field(max_length=40)
    strategy: str = Field(default="", max_length=300)


class PupilIn(CamelModel):
    """One pupil from the class profile: a code (never a name), their groups and a short note."""

    code: str = Field(min_length=1, max_length=20)
    groups: list[str] = Field(default_factory=list, max_length=12)
    note: str = Field(default="", max_length=300)


ReflectionOutcome = Literal["achieved", "mostly", "revisit", "not-assessed"]


class ReflectionIn(CamelModel):
    """A reflection on an earlier lesson with this class (#1241), opted in for planning."""

    lesson: str = Field(default="", max_length=160)
    date: str = Field(default="", max_length=10)
    outcome: ReflectionOutcome = "not-assessed"
    next_time: list[str] = Field(default_factory=list, max_length=12)
    notes: str = Field(default="", max_length=2000)


class LessonContext(CamelModel):
    """Everything known about the class and lesson, carried from the profile and step 1."""

    subject: str = Field(min_length=1, max_length=80)
    year_group: str = Field(default="", max_length=40)
    curriculum_name: str = Field(default="", max_length=80)
    curriculum_kind: CurriculumKind = "hub"
    class_name: str = Field(default="", max_length=60)
    attainment: str = Field(default="", max_length=40)
    needs: list[str] = Field(default_factory=list, max_length=30)
    prior_learning: str = Field(default="", max_length=1000)
    support_groups: list[SupportGroupIn] = Field(default_factory=list, max_length=12)
    #: The class's pupils by code (#1302), so the plan can name who gets which support.
    pupils: list[PupilIn] = Field(default_factory=list, max_length=60)
    #: The unit the lesson sits in: a curriculum unit, or one the teacher named.
    unit: str = Field(default="", max_length=160)
    topic: str = Field(min_length=1, max_length=160)
    duration_minutes: int = Field(ge=20, le=180)
    #: Standards the teacher or school supplied; always used ahead of anything the AI suggests.
    teacher_standards: str = Field(default="", max_length=2000)
    #: The teacher's latest opted-in reflections on this class, newest first (#1241).
    reflections: list[ReflectionIn] = Field(default_factory=list, max_length=5)


class StandardRef(CamelModel):
    """A curriculum reference the AI suggests, shown as "AI-suggested, check your framework"."""

    code: str = ""
    text: str


class SuggestGoalsInput(CamelModel):
    context: LessonContext
    #: The teacher's own goal, to improve rather than replace (slide 17).
    current_goal: str = Field(default="", max_length=400)


class GoalSuggestions(CamelModel):
    goals: list[str] = Field(default_factory=list)
    standards: list[StandardRef] = Field(default_factory=list)


MAX_PART_WORDS = 5000


class PlanSection(CamelModel):
    """One block of the lesson structure as the teacher left it on step 2."""

    phase: Phase
    title: str = Field(default="", max_length=80)
    minutes: int = Field(default=0, ge=0, le=180)
    teacher_notes: str = Field(default="", max_length=1500)
    #: The teacher's target length for the part (#1302); 0 lets the AI write the detail it needs.
    words: int = Field(default=0, ge=0, le=MAX_PART_WORDS)
    breakdown: Breakdown = ""


class ShapeInput(CamelModel):
    context: LessonContext
    goal: str = Field(min_length=3, max_length=400)
    sections: list[PlanSection] = Field(min_length=1, max_length=8)
    resources: list[str] = Field(default_factory=list, max_length=20)
    differentiation: list[str] = Field(default_factory=list, max_length=20)
    assessment: list[str] = Field(default_factory=list, max_length=20)
    instructions: str = Field(default="", max_length=2000)


class ShapedSection(CamelModel):
    phase: Phase
    title: str
    minutes: int
    activity: str
    check_for_understanding: str = ""


class ShapedLesson(CamelModel):
    sections: list[ShapedSection] = Field(default_factory=list)
    key_vocabulary: list[str] = Field(default_factory=list)
    misconceptions: list[str] = Field(default_factory=list)
    #: Gaps or unrealistic expectations in the teacher's input, with a practical fix each.
    improvements: list[str] = Field(default_factory=list)


class Overview(CamelModel):
    title: str
    summary: str = ""
    learning_objectives: list[str] = Field(default_factory=list)
    success_criteria: list[str] = Field(default_factory=list)
    key_vocabulary: list[str] = Field(default_factory=list)
    prior_knowledge: str = ""


class ChunkQuestion(CamelModel):
    question: str
    expected_answer: str = ""


class ChunkSupport(CamelModel):
    """What is done in one chunk for a support group or pupil code from the class."""

    who: str
    how: str


class LessonChunk(CamelModel):
    """One timed chunk of a stage (#1302); ``start`` and ``end`` count from the lesson's start."""

    start: int
    end: int
    title: str = ""
    teacher_does: str = ""
    pupils_do: str = ""
    modelling: str = ""
    questions: list[ChunkQuestion] = Field(default_factory=list)
    check_for_understanding: str = ""
    support: list[ChunkSupport] = Field(default_factory=list)
    extension: str = ""
    ta_guidance: str = ""
    contingency: str = ""


class SequenceStep(CamelModel):
    """Slide 40's starter / main activity / plenary, with timings that add up to the lesson."""

    phase: Phase
    title: str
    minutes: int
    teacher_does: str
    pupils_do: str
    check_for_understanding: str = ""
    #: The stage in timed chunks (#1302); lessons written before then have none.
    chunks: list[LessonChunk] = Field(default_factory=list)


class ScriptStep(CamelModel):
    phase: Phase
    minutes: int
    script: str


class PupilActivity(CamelModel):
    title: str
    instructions: str
    support: str = ""
    challenge: str = ""


class ResourceItem(CamelModel):
    name: str
    purpose: str = ""


class NeedAdaptation(CamelModel):
    need: str
    adaptation: str


class Differentiation(CamelModel):
    support: list[str] = Field(default_factory=list)
    challenge: list[str] = Field(default_factory=list)
    adaptations: list[NeedAdaptation] = Field(default_factory=list)


class AssessmentQuestion(CamelModel):
    question: str
    answer: str
    kind: Literal["recall", "understanding", "application", "reasoning"] = "understanding"


class Misconception(CamelModel):
    misconception: str
    correction: str


class Assessment(CamelModel):
    questions: list[AssessmentQuestion] = Field(default_factory=list)
    misconceptions: list[Misconception] = Field(default_factory=list)
    exit_ticket: str = ""


class LessonPlan(CamelModel):
    overview: Overview
    sequence: list[SequenceStep] = Field(default_factory=list)
    teacher_script: list[ScriptStep] = Field(default_factory=list)
    pupil_activities: list[PupilActivity] = Field(default_factory=list)
    resources: list[ResourceItem] = Field(default_factory=list)
    differentiation: Differentiation = Field(default_factory=Differentiation)
    assessment: Assessment = Field(default_factory=Assessment)
    standards: list[StandardRef] = Field(default_factory=list)
    #: Advice the teacher has not confirmed (a resource to prepare, an assumption to check).
    recommendations: list[str] = Field(default_factory=list)


class GenerateLessonInput(CamelModel):
    context: LessonContext
    goal: str = Field(min_length=3, max_length=400)
    shape: ShapedLesson
    resources: list[str] = Field(default_factory=list, max_length=20)
    differentiation: list[str] = Field(default_factory=list, max_length=20)
    assessment: list[str] = Field(default_factory=list, max_length=20)
    instructions: str = Field(default="", max_length=2000)
    #: The teacher's structure, for the detail asked of each part (#1269).
    sections: list[PlanSection] = Field(default_factory=list, max_length=8)


class QaIssue(CamelModel):
    section: str
    severity: Literal["minor", "major"] = "minor"
    problem: str
    correction: str


class QaReport(CamelModel):
    """Prompt 3 (slide 43): issues, and the plan with only the necessary corrections made."""

    issues: list[QaIssue] = Field(default_factory=list)
    plan: LessonPlan | None = None


class GeneratedLesson(CamelModel):
    plan: LessonPlan
    qa: list[QaIssue] = Field(default_factory=list)


class RegenerateInput(CamelModel):
    context: LessonContext
    goal: str = Field(min_length=3, max_length=400)
    plan: LessonPlan
    section: Section
    instructions: str = Field(default="", max_length=1000)


class ScriptSection(CamelModel):
    teacher_script: list[ScriptStep] = Field(default_factory=list)


class ActivitiesSection(CamelModel):
    pupil_activities: list[PupilActivity] = Field(default_factory=list)


class ResourcesSection(CamelModel):
    resources: list[ResourceItem] = Field(default_factory=list)
    differentiation: Differentiation = Field(default_factory=Differentiation)


class OverviewSection(CamelModel):
    overview: Overview
    sequence: list[SequenceStep] = Field(default_factory=list)


class AssessmentSection(CamelModel):
    assessment: Assessment


# --- My Lessons (#1238) ------------------------------------------------------------------------


class AdaptInput(CamelModel):
    """Adapt for another class: the saved lesson, re-planned for the target class's profile."""

    context: LessonContext
    goal: str = Field(min_length=3, max_length=400)
    plan: LessonPlan
    source_class: str = Field(default="", max_length=60)


PaperSize = Literal["A4", "Letter"]
#: The six built-in layouts (#1239, slide 33). ``detailed`` is the platform default.
BuiltInLayout = Literal[
    "quick-daily",
    "detailed",
    "guided-mentoring",
    "adaptive",
    "enquiry-discussion",
    "lesson-sequence",
]


class ExportMeta(CamelModel):
    """What the Word file's header shows; all of it comes from the teacher's saved lesson."""

    title: str = Field(min_length=1, max_length=160)
    class_name: str = Field(default="", max_length=60)
    subject: str = Field(default="", max_length=80)
    year_group: str = Field(default="", max_length=40)
    date: str = Field(default="", max_length=10)
    duration_minutes: int = Field(default=60, ge=1, le=600)
    goal: str = Field(default="", max_length=400)
    teacher_standards: str = Field(default="", max_length=2000)
    teacher_name: str = Field(default="", max_length=120)
    school_name: str = Field(default="", max_length=120)
    paper_size: PaperSize = "A4"
    period: str = Field(default="", max_length=40)
    pupil_count: int = Field(default=0, ge=0, le=200)


#: The file a lesson downloads as (#1304): Word, PowerPoint slides or PDF.
LessonFormat = Literal["docx", "pptx", "pdf"]


class ExportInput(CamelModel):
    meta: ExportMeta
    plan: LessonPlan
    layout: BuiltInLayout = "detailed"
    format: LessonFormat = "docx"


class ExportedFile(CamelModel):
    filename: str
    mime: str
    content_base64: str


# --- Templates (#1239) -------------------------------------------------------------------------

TemplateKind = Literal["docx", "pptx"]
SlotRole = Literal["fixed", "field", "clear"]
SlotMode = Literal["replace", "append", "inline"]
FieldKey = Literal[
    "lesson_title",
    "subject",
    "class_name",
    "year_group",
    "teacher",
    "school",
    "date",
    "duration",
    "period",
    "pupil_count",
    "big_question",
    "learning_objectives",
    "success_criteria",
    "standards",
    "prior_learning",
    "key_vocabulary",
    "starter",
    "modelling",
    "guided_practice",
    "independent_practice",
    "main_activity",
    "group_activity",
    "plenary",
    "exit_ticket",
    "check_for_understanding",
    "differentiation",
    "support",
    "challenge",
    "send_eal",
    "resources",
    "literacy",
    "real_world",
    "homework",
    "reflection",
    "misconceptions",
    "timing",
    "teacher_notes",
    "other",
]

#: Fields filled from the lesson's own details by code, never by the model.
META_FIELDS: frozenset[str] = frozenset(
    {
        "lesson_title",
        "subject",
        "class_name",
        "year_group",
        "teacher",
        "school",
        "date",
        "duration",
        "period",
        "pupil_count",
    }
)


class TemplateSlot(CamelModel):
    """One piece of text in the school's file: a paragraph, in the body, a table cell or a shape.

    ``id`` finds it again in the same file (``p3``, ``t0r5c1p0``, ``s3:12:p1``). ``group`` joins
    slots with the same text (a line repeated on every slide): they are classified and filled
    once, together.
    """

    id: str
    location: str
    context: str = ""
    original: str = ""
    max_chars: int = 300
    slide: int = 0
    group: str = ""


class SlotAnalysis(CamelModel):
    """The model's reading of one slot (prompt 1, slide 41)."""

    id: str
    role: SlotRole = "fixed"
    field: FieldKey | None = None
    label: str = ""
    purpose: str = ""
    mode: SlotMode = "replace"
    confidence: float = 0.5
    needs_confirmation: bool = False


class TemplateReading(CamelModel):
    slots: list[SlotAnalysis] = Field(default_factory=list)
    summary: str = ""
    sections: list[str] = Field(default_factory=list)
    repeatable_slides: list[int] = Field(default_factory=list)


class AnalysedSlot(TemplateSlot):
    """A slot with its role: what the teacher reviews and the server stores."""

    role: SlotRole = "fixed"
    field: FieldKey | None = None
    label: str = ""
    purpose: str = ""
    mode: SlotMode = "replace"
    confidence: float = 1.0
    needs_confirmation: bool = False


class TemplateFile(CamelModel):
    kind: TemplateKind
    filename: str = Field(default="template", max_length=200)
    content_base64: str = Field(min_length=8, max_length=14_000_000)


class AnalysedTemplate(CamelModel):
    kind: TemplateKind
    slots: list[AnalysedSlot] = Field(default_factory=list)
    summary: str = ""
    sections: list[str] = Field(default_factory=list)
    repeatable_slides: list[int] = Field(default_factory=list)
    slide_count: int = 0


class FillInput(CamelModel):
    """Prompt 2 (slide 42): the lesson written into the template's confirmed fields."""

    kind: TemplateKind
    slots: list[AnalysedSlot] = Field(min_length=1, max_length=2000)
    repeatable_slides: list[int] = Field(default_factory=list, max_length=60)
    plan: LessonPlan
    meta: ExportMeta
    context: LessonContext | None = None
    #: A plan the school filled in this template (#1262), as text: the AI matches its depth.
    example: str = Field(default="", max_length=20_000)


class SlotText(CamelModel):
    id: str
    text: str


class SlideCopy(CamelModel):
    """Another use of a repeatable slide, placed after it, with its own text."""

    slide: int
    values: list[SlotText] = Field(default_factory=list)


class FilledSlots(CamelModel):
    values: list[SlotText] = Field(default_factory=list)
    copies: list[SlideCopy] = Field(default_factory=list)


class SlotValue(CamelModel):
    id: str
    text: str = Field(default="", max_length=4000)
    ai_suggested: bool = False


class FilledTemplate(CamelModel):
    """The text for every field. A copy's values carry ids like ``copy0:s5:12:p1``."""

    values: list[SlotValue] = Field(default_factory=list)
    #: The source slide of each extra copy, in order: copy ``k`` repeats slide ``copies[k]``.
    copies: list[int] = Field(default_factory=list)
    issues: list[str] = Field(default_factory=list)


class RenderInput(CamelModel):
    file: TemplateFile
    slots: list[AnalysedSlot] = Field(min_length=1, max_length=2000)
    values: list[SlotValue] = Field(default_factory=list, max_length=4000)
    copies: list[int] = Field(default_factory=list, max_length=6)
    filename: str = Field(default="lesson", max_length=200)


# --- Previews and example plans (#1262) ------------------------------------------------------

OutlineKind = Literal["heading", "paragraph", "bullet", "table", "slide", "note"]


class OutlineBlock(CamelModel):
    """One piece of a document in reading order: a heading, a line, a table, a slide."""

    kind: OutlineKind
    text: str = ""
    #: A heading's level (0 is the title); a slide's number.
    level: int = 0
    rows: list[list[str]] = Field(default_factory=list)


class TemplateOutline(CamelModel):
    blocks: list[OutlineBlock] = Field(default_factory=list)
    truncated: bool = False


class LayoutPreviewInput(CamelModel):
    """A built-in layout filled with the sample lesson, read back as an outline."""

    meta: ExportMeta
    plan: LessonPlan
    layout: BuiltInLayout = "detailed"


class ExampleText(CamelModel):
    text: str
    chars: int
    truncated: bool = False


# --- Schemes of Learning (#1240, slide 22) -----------------------------------------------------

#: The three starting layouts: what the table stresses, not a different data shape.
SchemeLayout = Literal["term-overview", "weekly-sequence", "inclusive"]


class SchemeUnitIn(CamelModel):
    """A unit the scheme covers, in teaching order, with its topics (Hub names for UK curricula)."""

    title: str = Field(min_length=1, max_length=160)
    topics: list[str] = Field(default_factory=list, max_length=30)


#: What a column of a scheme's table holds (#1267, #1320): a field of the week, matched from
#: the heading; ``None`` is a column of its own that the AI writes under its heading.
SolField = Literal[
    "week", "dates", "unit", "topic", "objective", "lessons", "assessment", "support", "standards"
]

#: The most words a teacher may ask for in one column of one week (#1320).
MAX_COLUMN_WORDS = 300


class SchemeColumnIn(CamelModel):
    """One heading of the teacher's table (#1320): what it holds and how long it should be."""

    heading: str = Field(min_length=1, max_length=80)
    field: SolField | None = None
    #: About how many words each week's cell should have; 0 leaves it to the AI.
    words: int = Field(default=0, ge=0, le=MAX_COLUMN_WORDS)


class SchemeInput(CamelModel):
    """Plan a term: the class (``context.topic`` is the scheme's title), its units and the weeks."""

    context: LessonContext
    layout: SchemeLayout = "term-overview"
    units: list[SchemeUnitIn] = Field(min_length=1, max_length=12)
    weeks: int = Field(ge=1, le=20)
    lessons_per_week: int = Field(ge=1, le=7)
    #: Anything else the teacher wants the plan to respect (assessment dates, trips, priorities).
    notes: str = Field(default="", max_length=2000)
    #: The teacher's own table headings (#1320); empty: the layout's.
    columns: list[SchemeColumnIn] = Field(default_factory=list, max_length=12)


class SchemeStandard(CamelModel):
    code: str = ""
    text: str = ""
    #: False only for a standard the teacher or school supplied; set by code, not the model.
    ai_suggested: bool = True


class SchemeCell(CamelModel):
    """A week's text under one of the teacher's own headings (#1320)."""

    heading: str = ""
    text: str = ""


class SchemeWeek(CamelModel):
    """One row of the scheme. No bounds: Gemini refuses bounded nested schemas; code clips."""

    number: int = 0
    unit: str = ""
    topic: str = ""
    objective: str = ""
    #: One title per lesson that week, saying what pupils learn.
    lessons: list[str] = Field(default_factory=list)
    assessment: str = ""
    #: Adaptations for the class's needs and support groups (the inclusive layout's column).
    support: str = ""
    standards: list[SchemeStandard] = Field(default_factory=list)
    #: The columns of the teacher's own (no field), one per heading (#1320).
    cells: list[SchemeCell] = Field(default_factory=list)


class SchemePlan(CamelModel):
    overview: str = ""
    weeks: list[SchemeWeek] = Field(default_factory=list)


class RegenerateWeekInput(CamelModel):
    """One week rewritten in the light of the others, optionally following the teacher's note."""

    scheme: SchemeInput
    weeks: list[SchemeWeek] = Field(min_length=1, max_length=20)
    number: int = Field(ge=1, le=20)
    instruction: str = Field(default="", max_length=400)


# --- Scheme of learning templates and downloads (#1267) ----------------------------------------


class SolColumn(CamelModel):
    index: int = Field(ge=0, le=60)
    header: str = Field(default="", max_length=200)
    #: None: the column stays empty in a download.
    field: SolField | None = None


class SolAnalysis(CamelModel):
    """The week table found in a school's Word SOL template, and what fills each column."""

    table_index: int
    header_row: int
    columns: list[SolColumn]
    table_count: int


class SolRow(CamelModel):
    """One week as text, a value per field; the gateway builds these from the saved scheme."""

    week: str = Field(default="", max_length=200)
    dates: str = Field(default="", max_length=200)
    unit: str = Field(default="", max_length=400)
    topic: str = Field(default="", max_length=400)
    objective: str = Field(default="", max_length=4000)
    lessons: str = Field(default="", max_length=4000)
    assessment: str = Field(default="", max_length=4000)
    support: str = Field(default="", max_length=4000)
    standards: str = Field(default="", max_length=4000)
    #: Text for the teacher's own columns, by heading (#1320).
    cells: list[SchemeCell] = Field(default_factory=list, max_length=12)


class SolRenderInput(CamelModel):
    file: TemplateFile
    table_index: int = Field(ge=0, le=200)
    header_row: int = Field(ge=0, le=10)
    columns: list[SolColumn] = Field(max_length=60)
    rows: list[SolRow] = Field(max_length=20)
    filename: str = Field(default="scheme-of-learning", max_length=200)


class SchemeExportInput(CamelModel):
    """A scheme in the standard layout: a title, the class details, the overview and the weeks."""

    title: str = Field(min_length=1, max_length=160)
    details: list[str] = Field(default_factory=list, max_length=8)
    overview: str = Field(default="", max_length=2000)
    paper_size: PaperSize = "A4"
    rows: list[SolRow] = Field(max_length=20)
    #: The teacher's headings (#1320): the table has these columns instead of the standard ones.
    columns: list[SchemeColumnIn] = Field(default_factory=list, max_length=12)
