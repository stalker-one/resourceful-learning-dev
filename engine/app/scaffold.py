"""``python -m app.scaffold tool <key>`` — creates ``app/tools/<key>/`` from the standard layout.

The generated package is a working tool: it mounts under ``/tools/<key>``, exposes ``POST
/generate`` and ``GET /info``, builds curriculum context from the mirror, asks the model for a
structured draft, validates it deterministically, repairs once, and ships with tests that pass
against the fake provider. Everything tool-specific is marked ``TODO`` so the author only fills
in the schemas, the prompts and the checks. Layout: ``docs/workflow/feature-module-standard.md``.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from string import Template

ENGINE_ROOT = Path(__file__).resolve().parents[1]
TOOLS_DIR = ENGINE_ROOT / "app" / "tools"
DOCS_TOOLS_DIR = ENGINE_ROOT.parent / "docs" / "tools"

_KEY = re.compile(r"^[a-z][a-z0-9]*(-[a-z0-9]+)*$")


def names(key: str) -> dict[str, str]:
    if not _KEY.match(key):
        msg = f"key {key!r} must be kebab-case (e.g. 'worksheet-builder')"
        raise ValueError(msg)
    snake = key.replace("-", "_")
    pascal = "".join(part.capitalize() for part in key.split("-"))
    title = " ".join(part.capitalize() for part in key.split("-"))
    return {"key": key, "snake": snake, "pascal": pascal, "title": title}


# --- templates ---------------------------------------------------------------------------------
# ``$key`` etc. are substituted; ``$$`` is a literal dollar.

TEMPLATES: dict[str, str] = {
    "__init__.py": '''"""$title — engine tool ``$key``.

Mounted at ``/tools/$key`` when enabled; declared through ``TOOL`` for the registry.
"""

from app.tools.$snake.router import router
from app.tools.registry import ToolSpec

TOOL = ToolSpec(
    key="$key",
    version="0.1.0",
    router=router,
    description="TODO: one line on what $title produces",
)

__all__ = ["TOOL"]
''',
    "schemas.py": '''"""``$key`` contract with the server: request in, structured draft and result out."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class CurriculumRef(_Model):
    key_stage: str
    year_group: str
    subject_id: int
    unit_id: int | None = None
    topic_id: int


class ${pascal}Request(_Model):
    curriculum: CurriculumRef
    # TODO: the knobs this tool offers (count, difficulty, style …)
    count: int = Field(default=5, ge=1, le=30)


class ${pascal}Item(_Model):
    # TODO: the structure of one generated item
    prompt: str
    answer: str


class ${pascal}Draft(_Model):
    """What the model must return (the JSON schema for the structured call)."""

    title: str
    items: list[${pascal}Item] = Field(min_length=1)


class ${pascal}Result(_Model):
    draft: ${pascal}Draft
    findings: list[str]
    repairs: int
''',
    "prompts.py": '''"""Versioned prompts for ``$key``.

Bump ``VERSION`` whenever the wording changes; the version travels with every generated draft so
a regression can be pinned to a prompt change (#45).
"""

from __future__ import annotations

from app.tools.$snake.context import ToolContext
from app.tools.$snake.schemas import ${pascal}Request

NAME = "$key.generate"
VERSION = 1

SYSTEM = (
    "You write UK curriculum-aligned learning material for learners aged 5-18. "
    "Use British English. Answer only with JSON matching the schema you are given."
)


def user_prompt(request: ${pascal}Request, context: ToolContext) -> str:
    # TODO: everything the model needs, and nothing it does not.
    objectives = "\\n".join(f"- {o}" for o in context.objectives) or "- (none listed)"
    return (
        f"Key stage: {context.key_stage}, year group: {context.year_group}\\n"
        f"Subject: {context.subject_name}\\nUnit: {context.unit_name}\\n"
        f"Topic: {context.topic_name}\\n"
        f"Learning objectives:\\n{objectives}\\n\\n"
        f"Produce {request.count} items."
    )
''',
    "context.py": '''"""Curriculum context for ``$key`` from the Resource Hub mirror (ADR-0002).

Tools never query ``rh_*`` for lists — that is the ``/curriculum`` API — but the generation
context legitimately needs the names and objectives of the chosen topic, unit and subject.
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.hub.models import RhSubject, RhTopic, RhUnit
from app.tools.$snake.schemas import CurriculumRef


@dataclass(frozen=True, slots=True)
class ToolContext:
    key_stage: str
    year_group: str
    subject_name: str
    unit_name: str
    topic_name: str
    objectives: tuple[str, ...]


async def build_context(session: AsyncSession, ref: CurriculumRef) -> ToolContext:
    topic = await session.get(RhTopic, ref.topic_id)
    if topic is None:
        raise NotFoundError(f"Topic {ref.topic_id} is not in the curriculum mirror")
    unit = await session.get(RhUnit, topic.unit_id)
    subject = await session.get(RhSubject, unit.subject_id) if unit else None
    return ToolContext(
        key_stage=ref.key_stage,
        year_group=ref.year_group,
        subject_name=subject.name if subject else "",
        unit_name=unit.name if unit else "",
        topic_name=topic.name,
        objectives=tuple(topic.objectives),
    )
''',
    "generator.py": '''"""The model call for ``$key``: one structured generation."""

from __future__ import annotations

from app.core.llm import CallOptions, LlmService, Message, StructuredResult
from app.tools.$snake import prompts
from app.tools.$snake.context import ToolContext
from app.tools.$snake.schemas import ${pascal}Draft, ${pascal}Request


async def generate(
    llm: LlmService, request: ${pascal}Request, context: ToolContext
) -> StructuredResult[${pascal}Draft]:
    return await llm.generate_structured(
        ${pascal}Draft,
        [Message("system", prompts.SYSTEM), Message("user", prompts.user_prompt(request, context))],
        tool="$key",
        options=CallOptions(temperature=0.4, tags={"prompt": f"{prompts.NAME}@{prompts.VERSION}"}),
    )
''',
    "validator.py": '''"""Tool-specific rules for a ``$key`` draft.

Shared checks live in ``app.core.validators``; only this tool's own rules belong here.
"""

from __future__ import annotations

from app.core.pipeline import Finding
from app.tools.$snake.context import ToolContext
from app.tools.$snake.schemas import ${pascal}Draft, ${pascal}Request


def validate(draft: ${pascal}Draft, request: ${pascal}Request, context: ToolContext) -> list[Finding]:
    """Blocking findings force a repair round; advisory ones are returned with the result."""
    findings: list[Finding] = []
    if len(draft.items) != request.count:
        findings.append(
            Finding(
                severity="blocking",
                code="COUNT",
                message=f"expected {request.count} items, got {len(draft.items)}",
            )
        )
    for index, item in enumerate(draft.items, start=1):
        if not item.prompt.strip():
            findings.append(_blank(index, "prompt"))
        if not item.answer.strip():
            findings.append(_blank(index, "answer"))
    # TODO: tool-specific checks (mark totals, difficulty spread, curriculum alignment …)
    del context
    return findings


def _blank(index: int, field: str) -> Finding:
    return Finding(
        severity="blocking",
        code="EMPTY_FIELD",
        message=f"{field} is empty",
        item_ref=f"item{index}",
    )
''',
    "repair.py": '''"""One bounded repair round for ``$key``: findings in, corrected draft out."""

from __future__ import annotations

from collections.abc import Sequence

from app.core.llm import CallOptions, LlmService, Message, StructuredResult
from app.core.pipeline import Finding
from app.tools.$snake import prompts
from app.tools.$snake.context import ToolContext
from app.tools.$snake.schemas import ${pascal}Draft, ${pascal}Request


async def repair(
    llm: LlmService,
    request: ${pascal}Request,
    context: ToolContext,
    draft: ${pascal}Draft,
    findings: Sequence[Finding],
) -> StructuredResult[${pascal}Draft]:
    problems = "\\n".join(
        f"- {f.item_ref or 'all'}: {f.message}" + (f" ({f.suggestion})" if f.suggestion else "")
        for f in findings
    )
    return await llm.generate_structured(
        ${pascal}Draft,
        [
            Message("system", prompts.SYSTEM),
            Message("user", prompts.user_prompt(request, context)),
            Message("assistant", draft.model_dump_json(by_alias=True)),
            Message("user", f"Fix these problems and return the full corrected JSON:\\n{problems}"),
        ],
        tool="$key",
        purpose="generate",
        options=CallOptions(temperature=0.2, tags={"prompt": f"{prompts.NAME}@{prompts.VERSION}", "stage": "repair"}),
    )
''',
    "service.py": '''"""``$key`` on the shared generation pipeline (context → generate → validate → repair).

``TOOL_DEFINITION`` is what ``app.core.pipeline.run`` drives; ``validate`` composes the shared
validators over this tool's items. Keep tool-specific rules here, never in the pipeline.
"""

from __future__ import annotations

from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.llm import LlmService, StructuredResult
from app.core.pipeline import Finding, Item
from app.core.validators import curriculum_alignment, near_duplicates, reading_age, safety
from app.tools.$snake import generator, repair
from app.tools.$snake.context import ToolContext, build_context
from app.tools.$snake.prompts import NAME, VERSION
from app.tools.$snake.schemas import ${pascal}Draft, ${pascal}Request
from app.tools.$snake.validator import validate as tool_rules


class ${pascal}Tool:
    key = "$key"
    version = "0.1.0"
    prompt_version = f"{NAME}@{VERSION}"
    input_model = ${pascal}Request
    output_model = ${pascal}Draft

    async def build_context(self, session: AsyncSession, request: ${pascal}Request) -> ToolContext:
        return await build_context(session, request.curriculum)

    async def generate(
        self, llm: LlmService, request: ${pascal}Request, context: ToolContext
    ) -> StructuredResult[${pascal}Draft]:
        return await generator.generate(llm, request, context)

    async def validate(
        self,
        draft: ${pascal}Draft,
        request: ${pascal}Request,
        context: ToolContext,
        llm: LlmService | None,
    ) -> list[Finding]:
        items = self.items(draft)
        findings = tool_rules(draft, request, context)
        findings += near_duplicates(items)
        findings += safety(items)
        findings += reading_age(items, request.curriculum.key_stage)
        # TODO: maths_answers / mcq_options / marks_total / critic as this tool needs them
        return findings

    async def repair(
        self,
        llm: LlmService,
        draft: ${pascal}Draft,
        findings: Sequence[Finding],
        request: ${pascal}Request,
        context: ToolContext,
    ) -> StructuredResult[${pascal}Draft]:
        return await repair.repair(llm, request, context, draft, findings)

    async def alignment(self, session: AsyncSession, request: ${pascal}Request) -> list[Finding]:
        ref = request.curriculum
        return await curriculum_alignment(
            session,
            topic_id=ref.topic_id,
            unit_id=ref.unit_id,
            subject_id=ref.subject_id,
            key_stage=ref.key_stage,
            year_group=ref.year_group,
        )

    @staticmethod
    def items(draft: ${pascal}Draft) -> list[Item]:
        # TODO: map every field the shared validators can check (options, marks, expression …)
        return [
            Item(ref=f"item{index}", stem=item.prompt, answer=item.answer)
            for index, item in enumerate(draft.items, start=1)
        ]


TOOL_DEFINITION = ${pascal}Tool()
''',
    "router.py": '''"""HTTP surface of ``$key``.

The registry mounts this router at ``/tools/$key``.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import CurrentUser
from app.core.db import get_session
from app.core.db import get_database
from app.core.errors import EngineError
from app.core.jobs_api import JobAccepted, get_runner, run_as_job
from app.core.llm import LlmService, get_llm
from app.core.pipeline import RunOptions, run
from app.tools.$snake.schemas import ${pascal}Request, ${pascal}Result
from app.tools.$snake.service import TOOL_DEFINITION

router = APIRouter()


class ${pascal}RejectedError(EngineError):
    status_code = 422
    code = "${upper}_INVALID_CURRICULUM"


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": "$key", "version": request.app.state.tools.specs["$key"].version}


@router.post(
    "/generate",
    response_model=${pascal}Result | JobAccepted,
    response_model_by_alias=True,
    status_code=200,
)
async def generate(
    request: Request,
    response: Response,
    payload: ${pascal}Request,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    llm: Annotated[LlmService, Depends(get_llm)],
    wait: bool = False,
) -> ${pascal}Result | JobAccepted:
    """Runs as a job (202 ``{jobId}``, progress on ``/jobs/{id}/events``); ``?wait=true`` runs
    inline and returns the result."""
    problems = await TOOL_DEFINITION.alignment(session, payload)
    if problems:
        raise ${pascal}RejectedError(
            "The requested curriculum position is not in the mirror",
            details={"findings": [f.model_dump() for f in problems]},
        )
    if not wait:
        accepted = await run_as_job(
            get_runner(request),
            TOOL_DEFINITION,
            payload,
            db_session_factory=get_database(request).session,
            llm=llm,
            metrics=request.app.state.metrics,
            user=user,
        )
        response.status_code = 202
        return accepted
    result = await run(
        TOOL_DEFINITION,
        payload,
        session=session,
        llm=llm,
        metrics=request.app.state.metrics,
        options=RunOptions(user=user),
    )
    return ${pascal}Result(
        draft=result.output,
        findings=[f.message for f in result.findings],
        repairs=result.repairs,
    )
''',
    "tests/__init__.py": "",
    "tests/test_$snake.py": '''"""``$key``: validator rules, the generate route on the fake model, and the flag."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.llm.fake import FakeProvider
from app.main import create_app
from app.tools.$snake.context import ToolContext
from app.tools.$snake.schemas import ${pascal}Draft, ${pascal}Item, ${pascal}Request, CurriculumRef
from app.tools.$snake.validator import validate
from tests.conftest import TEST_SECRET, make_settings

CONTEXT = ToolContext("KS3", "Year 7", "Maths", "Fractions", "Fractions of amounts", ("Find",))
REQUEST = ${pascal}Request(
    curriculum=CurriculumRef(key_stage="KS3", year_group="Year 7", subject_id=9, topic_id=101),
    count=2,
)


def test_validator_flags_count_and_blanks() -> None:
    good = ${pascal}Draft(title="T", items=[${pascal}Item(prompt="a", answer="1"), ${pascal}Item(prompt="b", answer="2")])
    assert validate(good, REQUEST, CONTEXT) == []
    bad = ${pascal}Draft(title="T", items=[${pascal}Item(prompt="a", answer="1"), ${pascal}Item(prompt="A ", answer="")])
    findings = validate(bad, REQUEST, CONTEXT)
    assert [(f.code, f.item_ref, f.severity) for f in findings] == [
        ("EMPTY_FIELD", "item2", "blocking")
    ]


def test_routes_mount_only_when_the_flag_is_on() -> None:
    with TestClient(create_app(make_settings(features_enabled="$key", llm_provider="fake"))) as client:
        res = client.get("/tools/$key/info", headers={"x-service-secret": TEST_SECRET})
        assert res.status_code == 200
        assert res.json()["tool"] == "$key"
    with TestClient(create_app(make_settings(features_enabled=""))) as client:
        assert client.get("/tools/$key/info", headers={"x-service-secret": TEST_SECRET}).status_code == 404


def test_generate_route_requires_user_context_and_a_database() -> None:
    app = create_app(make_settings(features_enabled="$key", llm_provider="fake"))
    with TestClient(app) as client:
        provider = app.state.llm.provider
        assert isinstance(provider, FakeProvider)
        body = REQUEST.model_dump(by_alias=True)
        no_user = client.post("/tools/$key/generate", json=body, headers={"x-service-secret": TEST_SECRET})
        assert no_user.status_code == 401
        # With a user but no DATABASE_URL the context lookup is a clean 503, never a crash.
        res = client.post(
            "/tools/$key/generate",
            json=body,
            headers={
                "x-service-secret": TEST_SECRET,
                "x-user-context": '{"user_id": "u1", "role": "teacher", "school_id": "s1"}',
            },
        )
        assert res.status_code == 503
        assert res.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
''',
}

DOC_TEMPLATE = """# $title (`$key`)

**Status:** scaffolded — TODO: spec. Engine tool at `engine/app/tools/$snake`, mounted at
`/tools/$key` when `$key` is in `FEATURES_ENABLED`.

## What it produces
TODO

## Request → result
`POST /tools/$key/generate` with
`{ curriculum: { keyStage, yearGroup, subjectId, unitId?, topicId }, count }` →
`{ draft, findings, repairs }`. Curriculum context comes from the Resource Hub mirror (ADR-0002).

## Validation
TODO: deterministic checks in `validator.py`, then the LLM critic.
"""


def scaffold_tool(
    key: str, *, tools_dir: Path = TOOLS_DIR, docs_dir: Path | None = DOCS_TOOLS_DIR
) -> Path:
    """Writes the package; refuses to overwrite an existing tool."""
    subst = names(key)
    subst["upper"] = subst["snake"].upper()
    target = tools_dir / subst["snake"]
    if target.exists():
        msg = f"{target} already exists"
        raise FileExistsError(msg)
    for relative, template in TEMPLATES.items():
        path = target / Template(relative).substitute(subst)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(Template(template).substitute(subst), encoding="utf-8", newline="\n")
    if docs_dir is not None:
        docs_dir.mkdir(parents=True, exist_ok=True)
        doc = docs_dir / f"{key}.md"
        if not doc.exists():
            doc.write_text(Template(DOC_TEMPLATE).substitute(subst), encoding="utf-8", newline="\n")
    _format(target)
    return target


def _format(target: Path) -> None:
    """Long names make long lines; the formatter settles them so the result passes CI as is."""
    import shutil
    import subprocess

    ruff = shutil.which("ruff")
    # Fall back to the interpreter's own ruff when the venv is not on PATH (bare pytest runs).
    command = [ruff] if ruff else [sys.executable, "-m", "ruff"]
    subprocess.run([*command, "format", "--quiet", str(target)], check=False)  # noqa: S603
    subprocess.run([*command, "check", "--fix", "--quiet", str(target)], check=False)  # noqa: S603


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.scaffold")
    sub = parser.add_subparsers(dest="command", required=True)
    tool = sub.add_parser("tool", help="create app/tools/<key>/ from the standard layout")
    tool.add_argument("key", help="kebab-case feature key, e.g. worksheet-builder")
    tool.add_argument("--no-docs", action="store_true", help="do not create docs/tools/<key>.md")
    args = parser.parse_args(argv)
    try:
        target = scaffold_tool(args.key, docs_dir=None if args.no_docs else DOCS_TOOLS_DIR)
    except (ValueError, FileExistsError) as exc:
        print(f"error: {exc}", file=sys.stderr)  # noqa: T201 - CLI
        return 1
    print(f"created {target.relative_to(ENGINE_ROOT)}")  # noqa: T201 - CLI
    print(f"enable it with FEATURES_ENABLED={args.key} and run: pytest app/tools/{target.name}")  # noqa: T201
    return 0


if __name__ == "__main__":
    sys.exit(main())
