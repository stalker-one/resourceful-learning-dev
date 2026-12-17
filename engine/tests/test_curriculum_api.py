"""``/curriculum/*`` against a real PostgreSQL (``-m db``) seeded by the fake hub's sync.

The read API is what the server proxy (#35) and the client picker consume, so the assertions are
on the wire shape (camelCase), the availability filtering, conditional requests and the empty-mirror
behaviour — not on the ORM.
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.db import Database
from app.hub.client import HubClient
from app.hub.lookup import year_group_for_topic
from app.hub.models import RhKeyStage, RhSubject, RhSyncRun
from app.hub.sync import CurriculumSync
from app.main import create_app
from tests.conftest import TEST_SECRET, make_settings
from tests.hub_fake import FakeHub

pytestmark = pytest.mark.db

HEADERS = {"x-service-secret": TEST_SECRET}


async def _reset(db: Database) -> None:
    async with db.session() as session:
        for model in (RhSyncRun, RhKeyStage, RhSubject):
            await session.execute(model.__table__.delete())


async def _seed(migrated_url: str, hub: FakeHub) -> None:
    db = Database(migrated_url)
    client = HubClient(**hub.client_kwargs())
    try:
        await _reset(db)
        await CurriculumSync(client, db).run(trigger="manual")
    finally:
        await client.aclose()
        await db.dispose()


@pytest.fixture
def api(migrated_url: str) -> Iterator[TestClient]:
    """An app on the migrated database with the fixture tree synced into it."""
    import asyncio

    asyncio.run(_seed(migrated_url, FakeHub()))
    app = create_app(make_settings(database_url=migrated_url))
    with TestClient(app) as client:
        yield client


@pytest.fixture
def empty_api(migrated_url: str) -> Iterator[TestClient]:
    import asyncio

    async def wipe() -> None:
        db = Database(migrated_url)
        try:
            await _reset(db)
        finally:
            await db.dispose()

    asyncio.run(wipe())
    app = create_app(make_settings(database_url=migrated_url))
    with TestClient(app) as client:
        yield client


# --- tree ----------------------------------------------------------------------------------------


def test_key_stages_carry_their_year_groups(api: TestClient) -> None:
    res = api.get("/curriculum/keystages", headers=HEADERS)
    assert res.status_code == 200
    body = res.json()
    assert [k["code"] for k in body] == ["KS3", "KS4"]
    assert body[0] == {
        "code": "KS3",
        "name": "KS3",
        "sortOrder": 0,
        "yearGroups": [
            {"code": "Year 7", "name": "Year 7", "keyStage": "KS3", "sortOrder": 0},
            {"code": "Year 8", "name": "Year 8", "keyStage": "KS3", "sortOrder": 1},
        ],
    }
    assert [y["code"] for y in body[1]["yearGroups"]] == ["GCSE"]


def test_years_by_key_stage(api: TestClient) -> None:
    res = api.get("/curriculum/years", params={"keyStage": "KS4"}, headers=HEADERS)
    assert res.status_code == 200
    assert [y["code"] for y in res.json()] == ["GCSE"]

    missing = api.get("/curriculum/years", params={"keyStage": "KS9"}, headers=HEADERS)
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"

    assert api.get("/curriculum/years", headers=HEADERS).status_code == 422


def test_subjects_are_availability_aware(api: TestClient) -> None:
    def names(params: dict[str, str]) -> list[str]:
        res = api.get("/curriculum/subjects", params=params, headers=HEADERS)
        assert res.status_code == 200
        return [s["name"] for s in res.json()]

    # Different subjects for different year groups — straight from the availability edges.
    assert names({"keyStage": "KS3", "yearGroup": "Year 7"}) == ["Biology", "Maths"]
    assert names({"keyStage": "KS3", "yearGroup": "Year 8"}) == ["Maths"]
    assert names({"keyStage": "KS4", "yearGroup": "GCSE"}) == ["Biology", "Mathematics"]
    # Key stage alone is the union of its years; no filter is the whole mirror.
    assert names({"keyStage": "KS3"}) == ["Biology", "Maths"]
    assert names({}) == ["Biology", "Mathematics", "Maths"]
    assert names({"keyStage": "KS3", "yearGroup": "Year 13"}) == []
    assert (
        api.get("/curriculum/subjects", params={"keyStage": "KS9"}, headers=HEADERS).status_code
        == 404
    )


def test_units_are_narrowed_by_year_and_carry_topic_counts(api: TestClient) -> None:
    year7 = api.get(
        "/curriculum/units",
        params={"subjectId": 13, "keyStage": "KS3", "yearGroup": "Year 7"},
        headers=HEADERS,
    )
    assert year7.status_code == 200
    assert year7.json() == [
        {"id": 173, "subjectId": 13, "name": "UNIT 1: Cells", "sortOrder": 0, "topicCount": 2},
        {"id": 174, "subjectId": 13, "name": "UNIT 2: Ecosystems", "sortOrder": 1, "topicCount": 1},
    ]
    # Biology at GCSE is a different unit; unfiltered = every unit of the subject.
    gcse = api.get(
        "/curriculum/units",
        params={"subjectId": 13, "keyStage": "KS4", "yearGroup": "GCSE"},
        headers=HEADERS,
    ).json()
    assert [u["id"] for u in gcse] == [225]
    every = api.get("/curriculum/units", params={"subjectId": 13}, headers=HEADERS).json()
    assert sorted(u["id"] for u in every) == [173, 174, 225]

    unknown = api.get("/curriculum/units", params={"subjectId": 404}, headers=HEADERS)
    assert unknown.status_code == 404


def test_topics_and_topic_detail(api: TestClient) -> None:
    topics = api.get("/curriculum/topics", params={"unitId": 88}, headers=HEADERS)
    assert topics.status_code == 200
    assert topics.json() == [
        {
            "id": 431,
            "unitId": 88,
            "name": "Quadratic equations",
            "objectives": ["Solve by factorising", "Solve using the formula"],
            "sortOrder": 0,
        },
        {
            "id": 432,
            "unitId": 88,
            "name": "Completing the square",
            "objectives": ["Write a quadratic in completed-square form"],
            "sortOrder": 1,
        },
    ]
    assert api.get("/curriculum/topics", params={"unitId": 1}, headers=HEADERS).status_code == 404

    detail = api.get("/curriculum/topics/1001", headers=HEADERS)
    assert detail.status_code == 200
    assert detail.json() == {
        "id": 1001,
        "unitId": 300,
        "name": "1. Place value in large numbers",
        "objectives": [],
        "sortOrder": 0,
        "unit": {
            "id": 300,
            "subjectId": 9,
            "name": "UNIT 1: Number and place value",
            "sortOrder": 0,
            "topicCount": 1,
        },
        "subject": {"id": 9, "name": "Maths", "slug": None},
        # Unit 300 is offered in two year groups.
        "availableIn": [
            {"keyStage": "KS3", "yearGroup": "Year 7"},
            {"keyStage": "KS3", "yearGroup": "Year 8"},
        ],
        "slideSummaries": [],
    }
    assert api.get("/curriculum/topics/999", headers=HEADERS).status_code == 404


# --- search --------------------------------------------------------------------------------------


def test_search_ranks_topics_units_and_subjects_with_breadcrumbs(api: TestClient) -> None:
    res = api.get("/curriculum/search", params={"q": "cells"}, headers=HEADERS)
    assert res.status_code == 200
    body = res.json()
    assert body["query"] == "cells"
    kinds = [(h["kind"], h["id"]) for h in body["hits"]]
    # Stemming: "cells" finds "Cells" (unit) and "Observing cells …" (topic).
    assert ("unit", 173) in kinds
    assert ("topic", 828) in kinds
    topic_hit = next(h for h in body["hits"] if h["id"] == 828)
    assert topic_hit["subject"] == {"id": 13, "name": "Biology", "slug": None}
    assert topic_hit["unit"]["name"] == "UNIT 1: Cells"
    assert topic_hit["availableIn"] == [{"keyStage": "KS3", "yearGroup": "Year 7"}]
    assert body["hits"][0]["kind"] == "topic"  # topics outrank units, units outrank subjects
    assert body["total"] == len(body["hits"])


def test_search_respects_availability_filters(api: TestClient) -> None:
    def hits(params: dict[str, str | int]) -> list[tuple[str, int]]:
        res = api.get("/curriculum/search", params={"q": "quadratic", **params}, headers=HEADERS)
        assert res.status_code == 200
        return [(h["kind"], h["id"]) for h in res.json()["hits"]]

    # Names only (the hub sends no objectives): topic 432 "Completing the square" is not a hit.
    assert hits({}) == [("topic", 431), ("unit", 88)]
    assert hits({"keyStage": "KS4", "yearGroup": "GCSE"}) == [("topic", 431), ("unit", 88)]
    assert hits({"keyStage": "KS3"}) == []
    assert hits({"subjectId": 13}) == []
    assert hits({"limit": 1}) == [("topic", 431)]


def test_search_matches_subjects_and_substrings(api: TestClient) -> None:
    res = api.get("/curriculum/search", params={"q": "biol"}, headers=HEADERS).json()
    assert [(h["kind"], h["name"]) for h in res["hits"]] == [("subject", "Biology")]
    assert res["hits"][0]["unit"] is None
    assert res["hits"][0]["availableIn"] == [
        {"keyStage": "KS3", "yearGroup": "Year 7"},
        {"keyStage": "KS4", "yearGroup": "GCSE"},
    ]
    assert api.get("/curriculum/search", params={"q": "x"}, headers=HEADERS).status_code == 422
    nothing = api.get("/curriculum/search", params={"q": "zzzz"}, headers=HEADERS).json()
    assert nothing == {"query": "zzzz", "hits": [], "total": 0}


# --- conditional requests, empty mirror, auth ----------------------------------------------------


def test_etag_and_last_modified_come_from_the_sync(api: TestClient) -> None:
    first = api.get("/curriculum/keystages", headers=HEADERS)
    etag = first.headers["etag"]
    assert etag.startswith('W/"')
    assert first.headers["last-modified"].endswith(" GMT")
    assert first.headers["cache-control"] == "private, max-age=60"

    again = api.get("/curriculum/keystages", headers={**HEADERS, "If-None-Match": etag})
    assert again.status_code == 304
    assert again.headers["etag"] == etag
    assert again.content == b""

    # A different query is a different resource → different tag.
    other = api.get("/curriculum/years", params={"keyStage": "KS3"}, headers=HEADERS)
    assert other.headers["etag"] != etag


def test_empty_mirror_is_sync_pending_not_an_empty_tree(empty_api: TestClient) -> None:
    for path, params in (
        ("/curriculum/keystages", {}),
        ("/curriculum/subjects", {}),
        ("/curriculum/search", {"q": "cells"}),
    ):
        res = empty_api.get(path, params=params, headers=HEADERS)
        assert res.status_code == 503, path
        assert res.json()["error"]["code"] == "SYNC_PENDING"


def test_curriculum_routes_require_the_service_secret(api: TestClient) -> None:
    assert api.get("/curriculum/keystages").status_code == 401
    assert api.get("/curriculum/search", params={"q": "cells"}).status_code == 401


def test_mirror_stays_consistent_after_the_sync_prunes(api: TestClient, migrated_url: str) -> None:
    """Sanity: what the API serves is exactly what the last sync left (no stale rows)."""
    import asyncio

    hub = FakeHub()
    hub.remove_topic(432)
    asyncio.run(_seed(migrated_url, hub))
    topics = api.get("/curriculum/topics", params={"unitId": 88}, headers=HEADERS).json()
    assert [t["id"] for t in topics] == [431]
    detail = api.get("/curriculum/topics/431", headers=HEADERS).json()
    assert detail["unit"]["topicCount"] == 1


async def test_seed_helper_really_populates(migrated_url: str) -> None:
    await _seed(migrated_url, FakeHub())
    db = Database(migrated_url)
    try:
        async with db.session() as session:
            codes = (await session.execute(select(RhKeyStage.code))).scalars().all()
    finally:
        await db.dispose()
    assert sorted(codes) == ["KS3", "KS4"]


async def test_a_topic_resolves_its_own_year_group(migrated_url: str) -> None:
    """What a caller with only a topic id gets back (#282).

    Revision Roulette hands Test Me a topic without a year group, because a learner can spin
    without one. The mirror already knows where the topic sits, so nothing has to be guessed.
    """
    await _seed(migrated_url, FakeHub())
    db = Database(migrated_url)
    try:
        async with db.session() as session:
            # Unit 173 is Year 7 only.
            assert await year_group_for_topic(session, topic_id=827, key_stage="KS3") == "Year 7"
            # Unit 300 is offered in both Year 7 and Year 8; the earlier year is the safer guess.
            assert await year_group_for_topic(session, topic_id=1001, key_stage="KS3") == "Year 7"
            assert await year_group_for_topic(session, topic_id=1101, key_stage="KS4") == "GCSE"
            # The key stage is the caller's, so a mismatch resolves to nothing rather than to
            # some other key stage's year.
            assert await year_group_for_topic(session, topic_id=827, key_stage="KS4") is None
            assert await year_group_for_topic(session, topic_id=99999, key_stage="KS3") is None
    finally:
        await db.dispose()
