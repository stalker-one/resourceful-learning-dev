"""The LLM critic: a second model pass (``validate`` purpose) that reads the draft and reports
accuracy and clarity problems as findings with item refs. Runs last, after the deterministic
checks, because it costs a call."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.core.llm import CallOptions, LlmService, Message
from app.core.pipeline.types import Finding, Item

SYSTEM = (
    "You are a meticulous UK teacher reviewing generated learning material for learners aged "
    "5-18. Report only real problems: factual or mathematical errors, ambiguous wording, answers "
    "that do not match the question, content unsuitable for the age group, or items that do not "
    "fit the stated topic. Do not rewrite the material. Answer with JSON only."
)


def _describe_figure(figure: Any) -> str:
    """The drawing in words, so the critic can judge what the learner will actually see."""
    if not isinstance(figure, dict):
        return str(figure)
    kind = figure.get("kind", "drawing")
    parts = sorted(figure.items())
    rest = ", ".join(f"{n}={v}" for n, v in parts if n not in {"kind", "caption"})
    return f"{kind} ({rest})" if rest else str(kind)


class CriticFinding(BaseModel):
    item_ref: str = Field(description="the ref of the item, or 'all'")
    severity: Literal["blocking", "advisory"]
    code: Literal["INACCURATE", "UNCLEAR", "OFF_TOPIC", "UNSUITABLE", "OTHER"]
    message: str
    suggestion: str | None = None


class CriticReport(BaseModel):
    findings: list[CriticFinding] = Field(default_factory=list)


async def critic(
    llm: LlmService,
    items: Sequence[Item],
    *,
    tool: str,
    topic: str,
    key_stage: str | None = None,
    year_group: str | None = None,
) -> list[Finding]:
    if not items:
        return []
    lines = []
    for item in items:
        lines.append(f"[{item.ref}] {item.stem}")
        # The picture is part of the question, and at the lower key stages it is often most of
        # it: "What fraction is shaded?" means nothing without the shape beside it. Judging the
        # words alone had the critic calling perfectly good picture questions off-topic (#253).
        figure = item.extra.get("figure")
        if figure:
            lines.append(f"    picture: {_describe_figure(figure)}")
        if item.options:
            for index, option in enumerate(item.options):
                marker = " (correct)" if index == item.correct_index else ""
                lines.append(f"    {chr(65 + index)}. {option}{marker}")
        if item.answer:
            lines.append(f"    answer: {item.answer}")
    prompt = (
        f"Topic: {topic}\nAudience: {key_stage or ''} {year_group or ''}\n\n"
        "Material:\n" + "\n".join(lines) + "\n\nList the problems you find."
    )
    result = await llm.generate_structured(
        CriticReport,
        [Message("system", SYSTEM), Message("user", prompt)],
        tool=tool,
        purpose="validate",
        options=CallOptions(temperature=0.0, tags={"stage": "critic"}),
    )
    refs = {item.ref for item in items}
    found = [
        Finding(
            severity=f.severity,
            code=f"CRITIC_{f.code}",
            message=f.message,
            item_ref=f.item_ref if f.item_ref in refs else None,
            suggestion=f.suggestion,
            validator="critic",
        )
        for f in result.value.findings
    ]
    return _weigh(found, len(items))


#: Wrong maths is wrong however rare. Everything else the critic can say is a matter of degree.
_ALWAYS_BLOCKING = frozenset({"CRITIC_INACCURATE"})

#: Above this share of the questions, a soft problem is the sheet's problem rather than one
#: question's. 2 of 12 ships with a note; 3 of 12 does not; 1 of 3 does not.
_TOLERATED_SHARE = 0.2


def _weigh(findings: list[Finding], total: int) -> list[Finding]:
    """Decide which of the critic's complaints are worth throwing the worksheet away for (#255).

    A single tangential question used to cost the teacher the other eleven: any blocking finding
    binned the sheet, and "off topic" is exactly the sort of thing a model drifts into on a KS1
    picture topic without the questions being wrong. So a soft problem only blocks once it is
    enough of the sheet to be the sheet's problem.

    Accuracy is not on that scale. One wrong answer is one too many whatever the sheet's length,
    and a complaint about the whole sheet is not a minority of it by definition.
    """
    if total <= 0:
        return findings
    soft = {
        f.item_ref
        for f in findings
        if f.severity == "blocking" and f.code not in _ALWAYS_BLOCKING and f.item_ref is not None
    }
    if not soft or len(soft) / total > _TOLERATED_SHARE:
        return findings
    return [
        f.model_copy(update={"severity": "advisory"})
        if (f.severity == "blocking" and f.code not in _ALWAYS_BLOCKING and f.item_ref in soft)
        else f
        for f in findings
    ]
