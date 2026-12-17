"""Engine core against a real PostgreSQL + pgvector (``-m db``).

The database comes from ``TEST_DATABASE_URL`` (``postgresql+asyncpg://…``) when set, otherwise from
a throwaway ``pgvector/pgvector:pg17`` container via testcontainers when Docker is reachable.
Without either, these tests skip with a reason instead of failing — the core suite in
``test_core.py`` still runs everywhere.
"""

from __future__ import annotations

import asyncio
import uuid

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app.core.db import Database
from app.core.models import EngineJob, LlmCall, PromptVersion
from app.main import create_app
from tests.conftest import ENGINE_ROOT, make_settings

pytestmark = pytest.mark.db


def test_migration_creates_extension_and_tables(migrated_url: str) -> None:
    async def check() -> tuple[list[str], list[str]]:
        db = Database(migrated_url)
        try:
            async with db.engine.connect() as conn:
                ext = await conn.execute(
                    text("SELECT extname FROM pg_extension WHERE extname='vector'")
                )
                tables = await conn.execute(
                    text(
                        "SELECT table_name FROM information_schema.tables "
                        "WHERE table_schema='public' ORDER BY table_name"
                    )
                )
                return [row[0] for row in ext], [row[0] for row in tables]
        finally:
            await db.dispose()

    extensions, tables = asyncio.run(check())
    assert extensions == ["vector"]
    for expected in (
        "engine_jobs",
        "generation_cache",
        "llm_calls",
        "prompt_versions",
        "rh_keystages",
        "rh_year_groups",
        "rh_subjects",
        "rh_units",
        "rh_topics",
        "rh_availability",
        "rh_sync_runs",
    ):
        assert expected in tables


def test_migration_is_idempotent(migrated_url: str) -> None:
    config = Config(str(ENGINE_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(ENGINE_ROOT / "alembic"))
    config.cmd_opts = type("Opts", (), {"x": [f"url={migrated_url}"]})()
    command.upgrade(config, "head")  # already at head: a no-op, not an error


def test_models_round_trip_through_a_session(migrated_url: str) -> None:
    async def run() -> tuple[int, str, int]:
        db = Database(migrated_url)
        try:
            async with db.session() as session:
                prompt = PromptVersion(
                    name="worksheet.generate", version=1, template="…", checksum="abc"
                )
                job = EngineJob(
                    tool="worksheet-builder", user_id="u1", school_id="s1", request={"topicId": 431}
                )
                session.add_all([prompt, job])
                await session.flush()
                session.add(
                    LlmCall(
                        job_id=job.id,
                        tool="worksheet-builder",
                        purpose="generate",
                        model="gemini-2.5-flash",
                        prompt_version_id=prompt.id,
                        user_id="u1",
                        status="ok",
                        input_tokens=120,
                        output_tokens=80,
                        cost_usd=0.000123,
                        latency_ms=850,
                    )
                )
            async with db.session() as session:
                calls = (
                    (await session.execute(select(LlmCall).where(LlmCall.job_id == job.id)))
                    .scalars()
                    .all()
                )
                stored_job = await session.get(EngineJob, job.id)
                assert stored_job is not None
                return len(calls), stored_job.status, stored_job.request["topicId"]
        finally:
            await db.dispose()

    count, status, topic = asyncio.run(run())
    assert count == 1
    assert status == "queued"
    assert topic == 431


def test_unique_prompt_name_version_is_enforced(migrated_url: str) -> None:
    from sqlalchemy.exc import IntegrityError

    async def run() -> None:
        db = Database(migrated_url)
        name = f"dup-{uuid.uuid4().hex[:8]}"
        try:
            async with db.session() as session:
                session.add(PromptVersion(name=name, version=1, template="a", checksum="a"))
            with pytest.raises(IntegrityError):
                async with db.session() as session:
                    session.add(PromptVersion(name=name, version=1, template="b", checksum="b"))
        finally:
            await db.dispose()

    asyncio.run(run())


def test_ready_and_health_report_a_live_database(migrated_url: str) -> None:
    settings = make_settings(database_url=migrated_url)
    with TestClient(create_app(settings)) as client:
        ready = client.get("/ready")
        assert ready.status_code == 200
        assert ready.json()["checks"]["db"] == "ok"
        assert client.get("/health").json()["status"] == "ok"


def test_llm_service_writes_every_call_to_the_ledger(migrated_url: str) -> None:
    """Acceptance for #44: a real call (fake model, real database) lands in ``llm_calls``."""
    from decimal import Decimal

    from pydantic import BaseModel

    from app.core.llm import DatabaseRecorder, FakeProvider, LlmService, Message, Usage, load_prices
    from app.core.llm.errors import LLMOutputInvalidError

    class Answer(BaseModel):
        value: int

    tool = f"ledger-{uuid.uuid4().hex[:8]}"

    async def run() -> list[LlmCall]:
        db = Database(migrated_url)
        try:
            provider = FakeProvider(
                {"generate": "gemini-2.5-flash", "validate": "x", "critic": "x", "embed": "x"}
            )
            service = LlmService(provider, recorder=DatabaseRecorder(db), prices=load_prices(None))
            provider.queue_json({"value": 7}, usage=Usage(input_tokens=1_000, output_tokens=100))
            await service.generate_structured(Answer, [Message("user", "seven")], tool=tool)

            provider.queue_text("nope").queue_text("still nope")
            with pytest.raises(LLMOutputInvalidError):
                await service.generate_structured(Answer, [Message("user", "seven")], tool=tool)

            async with db.session() as session:
                rows = (
                    (
                        await session.execute(
                            select(LlmCall).where(LlmCall.tool == tool).order_by(LlmCall.created_at)
                        )
                    )
                    .scalars()
                    .all()
                )
                # Detach so the values survive the session closing.
                session.expunge_all()
                return list(rows)
        finally:
            await db.dispose()

    rows = asyncio.run(run())
    assert [r.status for r in rows] == ["ok", "invalid_output", "invalid_output"]
    assert rows[0].model == "gemini-2.5-flash"
    assert rows[0].purpose == "generate"
    assert (rows[0].input_tokens, rows[0].output_tokens) == (1_000, 100)
    # 1000 * 0.30/1M + 100 * 2.50/1M = 0.00055
    assert Decimal(str(rows[0].cost_usd)) == Decimal("0.000550")
    assert rows[1].error is not None
