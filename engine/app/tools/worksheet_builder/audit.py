"""Generate real worksheets and check that every answer is right (#1128).

    python -m app.tools.worksheet_builder.audit --count 6
    python -m app.tools.worksheet_builder.audit --key-stage KS1,KS2 --count 10 --out audit.json

The unit tests prove each check works on a drawing made for the test. This proves the *model*
produces sheets that pass them, which is a different question and the one that keeps biting: the
Year 2 time sheet that started this had four identical option clocks and a key naming one of
them, and every test in the repo was green.

So this asks the real generator for real sheets and reads them the way a teacher would:

- **clocks** — the hands are read off the drawing and compared with the answer, or with the time
  in the stem when the options are the clocks
- **arithmetic** — any `expression` is evaluated and compared with the answer
- **multiple choice** — the answer has to *be* one of the options, and `correctIndex` has to
  point at it
- **labels** — every number printed on a figure has to sit inside the drawing
- **promises** — a stem that sends the learner looking must carry something to look at

Each sheet costs real model calls, so the default count is small. Nothing is written to the
database: this generates, checks, and throws the sheet away.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import random
import sys
import uuid
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select

from app.core.db import Database
from app.core.llm import LlmService, build_provider
from app.core.pipeline import PipelineResult, RunOptions
from app.core.pipeline import run as run_pipeline
from app.core.render.svg import sanitise
from app.core.schemas.visual import demands_visual
from app.core.settings import get_settings
from app.core.validators.figure_reading import clock_from_svg, clock_from_text, clocks_agree
from app.core.validators.maths import MathsParseError, verify
from app.hub.models import RhAvailability, RhSubject, RhUnit
from app.tools.worksheet_builder.schemas import WorksheetInput
from app.tools.worksheet_builder.service import WorksheetTool, finalize


@dataclass(slots=True)
class Problem:
    """One thing wrong with one question."""

    sheet: str
    question: str
    code: str
    detail: str


@dataclass(slots=True)
class Report:
    sheets: int = 0
    questions: int = 0
    problems: list[Problem] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.problems


def _check_clock(sheet: str, q: Any, out: list[Problem]) -> None:
    """The hands against the answer, or against the stem when the options are the clocks."""
    option_svgs = [s for s in (getattr(q, "option_figures", None) or []) if s]
    if option_svgs:
        wanted = clock_from_text(q.stem)
        faces = [clock_from_svg(s) for s in option_svgs]
        if wanted is None or not any(faces):
            return
        matching = [i for i, f in enumerate(faces) if f and clocks_agree(f, wanted)]
        shown = ", ".join(str(f) if f else "?" for f in faces)
        if not matching:
            out.append(Problem(sheet, q.id, "CLOCK_NO_OPTION", f"wants {wanted}, drew {shown}"))
        elif len(matching) > 1:
            out.append(Problem(sheet, q.id, "CLOCK_AMBIGUOUS", f"{len(matching)} show {wanted}"))
        elif q.correct_index is not None and q.correct_index not in matching:
            out.append(
                Problem(
                    sheet,
                    q.id,
                    "CLOCK_WRONG_KEY",
                    f"key says {q.correct_index}, {wanted} is option {matching[0]}",
                )
            )
        return

    figure = getattr(q, "figure", None)
    svg = getattr(figure, "svg", None) if figure is not None else None
    drawn = clock_from_svg(svg if isinstance(svg, str) else None)
    stated = clock_from_text(q.answer)
    if drawn is not None and stated is not None and not clocks_agree(drawn, stated):
        out.append(Problem(sheet, q.id, "CLOCK_MISMATCH", f"drew {drawn}, answer {stated}"))


def _check_maths(sheet: str, q: Any, out: list[Problem]) -> None:
    if not q.expression or q.answer is None:
        return
    try:
        outcome = verify(str(q.expression), q.answer)
    except MathsParseError:
        return  # advisory by design; the critic reads these
    if not outcome.ok:
        out.append(
            Problem(
                sheet,
                q.id,
                "MATHS_WRONG",
                f"{q.expression} = {outcome.computed}, answer {q.answer!r}",
            )
        )


def _check_mcq(sheet: str, q: Any, out: list[Problem]) -> None:
    if q.type != "mcq" or not q.options:
        return
    labels = [str(o).strip() for o in q.options]
    answer = str(q.answer).strip()
    if q.correct_index is None:
        out.append(Problem(sheet, q.id, "MCQ_NO_KEY", "multiple choice with no correctIndex"))
        return
    if not 0 <= q.correct_index < len(labels):
        out.append(
            Problem(
                sheet, q.id, "MCQ_KEY_RANGE", f"correctIndex {q.correct_index} of {len(labels)}"
            )
        )
        return
    """
    The answer has to *be* an option.

    Compared loosely — "20 cm" against "20cm" — because a teacher reading the key cares that it
    names one of the four, not how it spaces them.
    """
    squash = lambda s: "".join(s.lower().split())  # noqa: E731
    if squash(labels[q.correct_index]) != squash(answer):
        if any(squash(x) == squash(answer) for x in labels):
            right = next(i for i, x in enumerate(labels) if squash(x) == squash(answer))
            out.append(
                Problem(
                    sheet,
                    q.id,
                    "MCQ_WRONG_KEY",
                    f"answer {answer!r} is option {right}, key says {q.correct_index}",
                )
            )
        else:
            out.append(
                Problem(
                    sheet,
                    q.id,
                    "MCQ_ANSWER_MISSING",
                    f"answer {answer!r} is not among {labels}",
                )
            )
    if len({squash(x) for x in labels}) != len(labels):
        out.append(Problem(sheet, q.id, "MCQ_DUPLICATE_OPTIONS", f"{labels}"))


def _check_figure(sheet: str, q: Any, out: list[Problem]) -> None:
    figure = getattr(q, "figure", None)
    svg = getattr(figure, "svg", None) if figure is not None else None
    if isinstance(svg, str):
        clean = sanitise(svg)
        if clean is None:
            out.append(
                Problem(sheet, q.id, "FIGURE_UNREADABLE", "the drawing could not be sanitised")
            )
        elif clean.clipped_labels:
            out.append(Problem(sheet, q.id, "LABEL_CLIPPED", ", ".join(clean.clipped_labels)))
    elif demands_visual(q.stem):
        out.append(Problem(sheet, q.id, "PROMISED_NO_PICTURE", q.stem[:70]))


def check(sheet_name: str, document: Any, report: Report) -> None:
    for section in document.sections:
        for q in section.questions:
            report.questions += 1
            _check_clock(sheet_name, q, report.problems)
            _check_maths(sheet_name, q, report.problems)
            _check_mcq(sheet_name, q, report.problems)
            _check_figure(sheet_name, q, report.problems)


async def _targets(
    db: Database, key_stages: list[str], count: int, seed: int, match: str = ""
) -> list[dict[str, Any]]:
    """Units to build sheets from, spread across the key stages asked for."""
    rng = random.Random(seed)  # noqa: S311 - picking units to audit, not a secret
    picked: list[dict[str, Any]] = []
    async with db.session() as session:
        for stage in key_stages:
            rows = (
                await session.execute(
                    select(
                        RhAvailability.unit_id,
                        RhAvailability.year_group_code,
                        RhUnit.name,
                        RhUnit.subject_id,
                        RhSubject.name,
                    )
                    .join(RhUnit, RhUnit.id == RhAvailability.unit_id)
                    .join(RhSubject, RhSubject.id == RhUnit.subject_id)
                    .where(RhAvailability.key_stage_code == stage)
                )
            ).all()
            rng.shuffle(rows)
            for unit_id, year, unit_name, subject_id, subject in rows:
                picked.append(
                    {
                        "keyStage": stage,
                        "yearGroup": year,
                        "unitId": unit_id,
                        "unit": unit_name,
                        "subjectId": subject_id,
                        "subject": subject,
                    }
                )
    if match:
        # Aim the audit at one kind of unit — `--match time` is how the clock questions that
        # started this get checked without generating the whole curriculum.
        needle = match.casefold()
        picked = [p for p in picked if needle in f"{p['unit']} {p['subject']}".casefold()]
    rng.shuffle(picked)
    return picked[:count]


async def audit(
    key_stages: list[str], count: int, seed: int, minutes: int, match: str = ""
) -> Report:
    settings = get_settings()
    db = Database(settings.database_url)
    llm = LlmService(build_provider(settings))
    tool = WorksheetTool()
    report = Report()
    try:
        targets = await _targets(db, key_stages, count, seed, match)
        if not targets:
            print("nothing to audit for those key stages", file=sys.stderr)
            return report
        for i, t in enumerate(targets, 1):
            name = f"{t['keyStage']} {t['yearGroup']} {t['subject']} / {t['unit']}"
            print(f"[{i}/{len(targets)}] {name} … ", end="", flush=True)
            request = WorksheetInput.model_validate(
                {
                    "curriculum": {
                        "keyStage": t["keyStage"],
                        "yearGroup": t["yearGroup"],
                        "subjectId": t["subjectId"],
                        "unitId": t["unitId"],
                    },
                    "lengthMinutes": minutes,
                }
            )
            try:
                async with db.session() as session:
                    # The same pipeline the router runs, minus the pictures, the cover and the
                    # save: this is checking the questions, not decorating or keeping them.
                    result: PipelineResult[Any] = await run_pipeline(
                        tool, request, session=session, llm=llm, options=RunOptions()
                    )
                    context = await tool.build_context(session, request)
                    document = finalize(
                        result,
                        request,
                        context,
                        model=llm.model_for("generate"),
                        document_id=uuid.uuid4(),
                        concepts=tool.concepts,
                        concept=tool.concept,
                    )
            except Exception as exc:  # one bad sheet must not stop the audit
                """
                Say *which* check refused it.

                A rejected sheet is the pipeline working — it would rather produce nothing than
                something wrong — but "did not pass validation" tells nobody what to fix. The
                findings ride along on the error, so they go in the report.
                """
                details = getattr(exc, "details", None) or {}
                findings = details.get("findings") or []
                if findings:
                    for f in findings[:6]:
                        report.problems.append(
                            Problem(
                                name,
                                str(f.get("item_ref") or "-"),
                                f"REJECTED:{f.get('code', '?')}",
                                str(f.get("message", ""))[:140],
                            )
                        )
                else:
                    report.problems.append(
                        Problem(name, "-", "GENERATE_FAILED", str(exc)[:160])
                    )
                print("rejected" if findings else "FAILED")
                continue
            before = len(report.problems)
            report.sheets += 1
            check(name, document, report)
            found = len(report.problems) - before
            print("ok" if not found else f"{found} problem(s)")
    finally:
        await db.dispose()
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate worksheets and check their answers.")
    parser.add_argument("--count", type=int, default=5, help="how many sheets to generate")
    parser.add_argument("--key-stage", default="KS1,KS2,KS3", help="comma separated, e.g. KS1,KS2")
    parser.add_argument("--minutes", type=int, default=20, help="worksheet length")
    parser.add_argument("--seed", type=int, default=0, help="which units get picked")
    parser.add_argument("--match", default="", help="only units whose name contains this")
    parser.add_argument("--out", default="", help="write the problems to this JSON file")
    args = parser.parse_args(argv)

    stages = [s.strip().upper() for s in args.key_stage.split(",") if s.strip()]
    report = asyncio.run(audit(stages, args.count, args.seed, args.minutes, args.match))

    print()
    print(
        f"{report.sheets} sheet(s), {report.questions} question(s), "
        f"{len(report.problems)} problem(s)"
    )
    for p in report.problems:
        print(f"  {p.code:<22} {p.sheet} [{p.question}] {p.detail}")
    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            json.dump([vars(p) for p in report.problems], fh, indent=2)
        print(f"written to {args.out}")
    return 0 if report.ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
