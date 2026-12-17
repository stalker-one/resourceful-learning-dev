"""Real Gemini run of ``worksheet-builder`` (``pytest -m live``, needs ``GEMINI_API_KEY``).

Generates one 10-minute sheet for a real-hub topic with the production prompt, runs every
deterministic check, allows the one repair round the pipeline would, and prints the final draft
in the ``fixtures/llm`` format so a good run can be committed as a new golden fixture. Spends
tokens; deselected by default.
"""

from __future__ import annotations

import json
import os
import time
from dataclasses import asdict

import pytest

from app.core.llm import ListRecorder, LlmService
from app.core.llm.gemini import GeminiProvider
from app.tools.worksheet_builder.context import DIFFICULTY_DESCRIPTORS, WorksheetContext
from app.tools.worksheet_builder.generator import generate
from app.tools.worksheet_builder.repair import repair
from app.tools.worksheet_builder.schemas import WorksheetInput
from app.tools.worksheet_builder.validator import structural

pytestmark = pytest.mark.live

API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL = os.environ.get("GEMINI_MODEL_GENERATE", "gemini-2.5-flash")

# A real Resource Hub topic (KS3 Year 7 Maths) as the mirror holds it; ids as of the 2026-09 sync.
REQUEST = WorksheetInput.model_validate(
    {
        "curriculum": {
            "keyStage": "KS3",
            "yearGroup": "Year 7",
            "subjectId": int(os.environ.get("WB_LIVE_SUBJECT_ID", "9")),
            "unitId": int(os.environ.get("WB_LIVE_UNIT_ID", "300")),
            "topicId": int(os.environ.get("WB_LIVE_TOPIC_ID", "1001")),
        },
        "lengthMinutes": 10,
    }
)
CONTEXT = WorksheetContext(
    topic_id=REQUEST.curriculum.topic_id,
    topic_name=os.environ.get("WB_LIVE_TOPIC", "Place value in large numbers"),
    unit_id=REQUEST.curriculum.unit_id or 0,
    unit_name=os.environ.get("WB_LIVE_UNIT", "Number and place value"),
    subject_id=REQUEST.curriculum.subject_id,
    subject_name=os.environ.get("WB_LIVE_SUBJECT", "Maths"),
    objectives=(),
    key_stage="KS3",
    year_group="Year 7",
    difficulty_notes=(
        f"foundation = {DIFFICULTY_DESCRIPTORS['KS3']['foundation']}; "
        f"higher = {DIFFICULTY_DESCRIPTORS['KS3']['higher']}; roughly half of each"
    ),
    exam_board_notes="",
)


@pytest.fixture
def llm() -> LlmService:
    if not API_KEY:
        pytest.skip("GEMINI_API_KEY not set")
    models = {
        "generate": MODEL,
        "validate": MODEL,
        "critic": MODEL,
        "embed": "gemini-embedding-001",
    }
    return LlmService(GeminiProvider(api_key=API_KEY, models=models), recorder=ListRecorder())


async def test_live_generate_validates_and_prints_a_fixture(llm: LlmService) -> None:
    started = time.perf_counter()
    result = await generate(llm, REQUEST, CONTEXT)
    draft = result.value
    findings = structural(draft, REQUEST, CONTEXT)
    rounds = 0
    if any(f.is_blocking for f in findings):
        print("\nfirst draft needs repair:")  # noqa: T201
        for f in findings:
            print(f"  {f.severity:9} {f.code:24} {f.item_ref or '-':4} {f.message}")  # noqa: T201
        result = await repair(llm, draft, findings, REQUEST, CONTEXT)
        draft = result.value
        findings = structural(draft, REQUEST, CONTEXT)
        rounds = 1
    elapsed = time.perf_counter() - started

    print(  # noqa: T201 - recorder
        "\n"
        + json.dumps(
            {
                "kind": "json",
                "model": result.model,
                "usage": asdict(result.usage),
                "latency_ms": result.latency_ms,
                "value": draft.model_dump(mode="json", by_alias=True),
            },
            indent=2,
            ensure_ascii=False,
        )
    )
    print(  # noqa: T201
        f"\n{len(draft.questions)} questions, {rounds} repair(s), {elapsed:.1f}s; findings:"
    )
    for f in findings:
        print(f"  {f.severity:9} {f.code:24} {f.item_ref or '-':4} {f.message}")  # noqa: T201

    assert [s.id for s in draft.sections] == ["A", "B", "C"]
    assert len(draft.questions) == 6
    assert elapsed < 60
    assert not [f for f in findings if f.is_blocking], "still blocking after one repair"
