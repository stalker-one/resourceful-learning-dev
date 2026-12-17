"""Real Resource Hub calls. Opt in with ``pytest -m live tests/test_hub_live.py -s`` and
``RESOURCEHUB_API_KEY`` (+ ``RESOURCEHUB_API_URL``) in the environment.

Deselected by default (CI runs ``-m "not live"``). With ``-s`` every endpoint's first answer is
printed in the ``tests/fixtures/hub/curriculum.json`` format so the authored fixture can be
replaced by recorded shapes — see ``tests/fixtures/hub/README.md``.
"""

from __future__ import annotations

import json
import os
from typing import Any

import pytest

from app.hub.client import HubClient
from app.hub.sync import fetch_curriculum

pytestmark = pytest.mark.live

API_URL = os.environ.get("RESOURCEHUB_API_URL", "https://hub.resourcefullearning.co.uk/api")
API_KEY = os.environ.get("RESOURCEHUB_API_KEY", "")


@pytest.fixture
async def client() -> Any:
    if not API_KEY:
        pytest.skip("RESOURCEHUB_API_KEY not set")
    hub = HubClient(API_URL, API_KEY, concurrency=2)
    try:
        yield hub
    finally:
        await hub.aclose()


def _print(label: str, value: Any) -> None:
    print(f"\n--- {label}\n{json.dumps(value, indent=2, ensure_ascii=False)}")  # noqa: T201


async def test_live_shapes_of_each_endpoint(client: HubClient) -> None:
    """Prints one raw record per level so the field names can be recorded."""
    stages = await client.list_key_stages()
    assert stages, "the hub returned no key stages"
    _print("keystages[0].raw", stages[0].raw)

    years = await client.list_year_groups(stages[0].code)
    assert years
    _print(f"years?keyStage={stages[0].code} [0].raw", years[0].raw)

    subjects = await client.list_subjects(stages[0].code, years[0].code)
    assert subjects
    _print("subjects[0].raw", subjects[0].raw)

    units = await client.list_units(subjects[0].id, stages[0].code, years[0].code)
    assert units
    _print("units[0].raw", units[0].raw)

    topics = await client.list_topics(units[0].id)
    assert topics
    _print("topics[0].raw", topics[0].raw)
    _print(
        "parsed topic",
        {
            "id": topics[0].id,
            "name": topics[0].name,
            "unit_id": topics[0].unit_id,
            "objectives": list(topics[0].objectives),
        },
    )


async def test_live_full_tree_fetch(client: HubClient) -> None:
    """The whole tree in memory: sizes and request count, for the schedule and budget."""
    snapshot = await fetch_curriculum(client)
    _print("totals", {**snapshot.totals(), "requests": snapshot.requests})
    assert snapshot.totals()["topics"] > 0
