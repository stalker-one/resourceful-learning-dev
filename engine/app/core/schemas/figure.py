"""The picture a question can carry (#232).

A primary worksheet is mostly pictures: five apples to count, a ten frame, a circle in quarters,
a clock face. The renderer has drawn these since #53 (``app.core.render.figures``), but the
generator never produced one, because the field it fills was a free-form object — and a model
answering a structured-output schema cannot invent the shape of an object nobody described.

So the spec is flat and typed: a ``kind`` the model picks from a list, and the handful of numbers
that kind needs, each one optional and named for what it means. A question asking "how many
squares?" now carries ``{kind: "counters", count: 4}`` and the sheet draws four squares, instead
of writing "4 squares" in words and leaving the child nothing to count.

The kinds live here rather than beside the drawing code because ``app.core.render`` imports this
package, and the arrow only goes that way.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

from app.core.schemas.text import said_or_none

FigureKind = Literal[
    # primary: what a KS1 or KS2 sheet is mostly made of
    "counters",
    "ten_frame",
    "array",
    "number_line",
    "fraction_bar",
    "fraction_circle",
    "clock",
    "shape",
    "symmetry",
    "angle",
    # secondary
    "rectangle",
    "triangle",
    "line",
    "quadratic",
    "bars",
]


class QuestionFigure(BaseModel):
    """What to draw beside a question.

    Every field but ``kind`` is optional: each kind reads the two or three that mean something to
    it and ignores the rest, so one flat model covers all thirteen without nesting.
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    #: The drawing itself, written by the model (#398). Fifteen hand-written maths primitives
    #: cannot serve 1622 curriculum topics: a Year 10 question about plant cell walls has no
    #: `kind` to reach for, so it used to get a blue diamond. Now the model draws what the
    #: question is about — a structural formula, a particle arrangement, a labelled organ — and
    #: `app.core.render.svg` rebuilds it from a whitelist before it reaches a PDF.
    svg: str | None = Field(
        default=None,
        description="One self-contained SVG drawing what this question is about, no external refs.",
    )
    #: What the drawing depicts, in one factual sentence. Not decoration: the validator reads it
    #: to check the figure agrees with the answer, and the answer sheet prints it.
    shows: str | None = Field(
        default=None, description="One sentence stating factually what the drawing shows."
    )
    alt: str | None = Field(default=None, description="Accessible description of the drawing.")
    #: What to show as a small generated picture instead of a drawing (#402). A short noun
    #: phrase — "a British two pence coin", "a human canine tooth". For the illustrative case
    #: only: a generated image cannot put exactly six sides on a shape, so anything the answer
    #: depends on belongs in `svg` above. Filled by the pipeline with the file it generated.
    picture: str | None = Field(
        default=None,
        description="A short noun phrase to illustrate, where a picture makes the question "
        "easier to read. Never for anything the answer depends on counting.",
    )
    picture_path: str | None = Field(
        default=None, description="Set by the engine: where the generated picture was stored."
    )

    #: One of the legacy maths primitives. Only for documents stored before #398; new sheets
    #: draw instead. Optional so a drawn figure needs no pretend kind.
    kind: FigureKind | None = None
    caption: str | None = Field(default=None, description="A short label under the drawing.")

    # counting and grouping
    count: int | None = Field(default=None, description="counters: how many objects to draw.")
    per_row: int | None = Field(default=None, description="counters: objects per row.")
    filled: int | None = Field(default=None, description="ten_frame: how many cells are filled.")
    rows: int | None = Field(default=None, description="array: number of rows.")
    columns: int | None = Field(default=None, description="array: number of columns.")

    # fractions
    parts: int | None = Field(default=None, description="fraction_bar/circle: total parts.")
    shaded: int | None = Field(default=None, description="fraction_bar/circle: parts shaded.")

    # time
    hour: int | None = Field(default=None, description="clock: the hour hand, 0-11.")
    minute: int | None = Field(default=None, description="clock: the minute hand, 0-59.")

    # number line
    min: int | None = Field(default=None, description="number_line: first tick.")
    max: int | None = Field(default=None, description="number_line: last tick.")
    mark: float | None = Field(default=None, description="number_line: a value to ring.")
    jumps: list[int] | None = Field(default=None, description="number_line: arcs to draw.")

    # shapes and measures
    name: str | None = Field(default=None, description="shape/symmetry: triangle, square…")
    lines: int | None = Field(default=None, description="symmetry: how many mirror lines.")
    show: bool | None = Field(default=None, description="symmetry: draw them, or leave them.")
    degrees: float | None = Field(default=None, description="angle: the turn between the rays.")
    show_degrees: bool | None = Field(
        default=None, description="angle: print the size (never when it is the answer)."
    )
    width: float | None = Field(default=None, description="rectangle: width label.")
    height: float | None = Field(default=None, description="rectangle/triangle: height label.")
    base: float | None = Field(default=None, description="triangle: base label.")

    # graphs and charts
    m: float | None = Field(default=None, description="line: gradient of y = mx + c.")
    c: float | None = Field(default=None, description="line/quadratic: the constant term.")
    a: float | None = Field(default=None, description="quadratic: the x² coefficient.")
    b: float | None = Field(default=None, description="quadratic: the x coefficient.")
    x_min: float | None = Field(default=None, description="line/quadratic: left of the axis.")
    x_max: float | None = Field(default=None, description="line/quadratic: right of the axis.")
    values: list[float] | None = Field(default=None, description="bars: the bar heights.")
    labels: list[str] | None = Field(default=None, description="bars: a label per bar.")

    #: A `picture` of "null" is worse than a printed word: it sends the image chain looking
    #: for one in nine libraries. See `app.core.schemas.text`.
    _blank_prose = field_validator("picture", "shows", "alt", "caption", mode="before")(
        classmethod(lambda cls, value: said_or_none(value))
    )

    def params(self) -> dict[str, Any]:
        """The numbers this kind needs, in the snake_case the drawing code reads."""
        data = self.model_dump(exclude_none=True, by_alias=False)
        for field in ("kind", "caption", "svg", "shows", "alt", "picture", "picture_path"):
            data.pop(field, None)
        return data

    @property
    def is_drawn(self) -> bool:
        """True when the model drew this figure rather than naming a legacy primitive."""
        return bool(self.svg and self.svg.strip())

    @property
    def is_pictured(self) -> bool:
        """True once a generated picture has been stored for this figure (#402)."""
        return bool(self.picture_path and str(self.picture_path).strip())


__all__ = ["FigureKind", "QuestionFigure"]
