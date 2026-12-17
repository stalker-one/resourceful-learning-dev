"""HubClient against the fake hub: auth, parsing, retries, pagination, snapshot fetch."""

from __future__ import annotations

from collections import deque

import httpx
import pytest

from app.hub.client import (
    HubAuthError,
    HubClient,
    HubError,
    HubResponseError,
    unwrap_list,
)
from app.hub.sync import fetch_curriculum
from tests.hub_fake import FakeHub


@pytest.fixture
def hub() -> FakeHub:
    return FakeHub()


async def test_client_sends_the_bearer_key_and_parses_each_level(hub: FakeHub) -> None:
    client = HubClient(**hub.client_kwargs())
    try:
        # Key stages and year groups are plain strings on the wire: code = name = the string.
        stages = await client.list_key_stages()
        assert [s.code for s in stages] == ["KS3", "KS4"]
        assert stages[0].name == "KS3"
        assert [s.sort_order for s in stages] == [0, 1]  # list order, the hub sends none
        assert stages[0].raw == {"code": "KS3", "name": "KS3"}

        years = await client.list_year_groups("KS4")
        assert [(y.code, y.key_stage_code) for y in years] == [("GCSE", "KS4")]

        subjects = await client.list_subjects("KS4", "GCSE")
        assert [(s.id, s.name, s.slug) for s in subjects] == [
            (13, "Biology", None),
            (15, "Mathematics", None),
        ]

        units = await client.list_units(13, "KS4", "GCSE")
        assert [(u.id, u.subject_id, u.name) for u in units] == [
            (225, 13, "UNIT 1: Breathing and respiration")
        ]
        assert units[0].raw["unitNumber"] == 1

        # Topics use "title" and carry no objectives.
        cells = await client.list_topics(173)
        assert [(t.id, t.name, t.unit_id) for t in cells] == [
            (827, "1. The common processes of all living organisms", 173),
            (828, "2. Observing cells with a light microscope", 173),
        ]
        assert cells[0].objectives == ()
        assert cells[1].sort_order == 1

        # Should the hub ever send objectives, strings and {"text": …} objects both work.
        maths = await client.list_topics(88)
        assert maths[0].objectives == ("Solve by factorising", "Solve using the formula")
        assert maths[1].objectives == ("Write a quadratic in completed-square form",)
    finally:
        await client.aclose()

    assert hub.requests[0] == ("v1/curriculum/keystages", {})
    assert (
        "v1/curriculum/units",
        {"subjectId": "13", "keyStage": "KS4", "yearGroup": "GCSE"},
    ) in (hub.requests)


async def test_wrong_key_is_an_auth_error_without_retries(hub: FakeHub) -> None:
    client = HubClient(**{**hub.client_kwargs(), "api_key": "nope"})
    try:
        with pytest.raises(HubAuthError) as info:
            await client.list_key_stages()
    finally:
        await client.aclose()
    assert info.value.code == "HUB_UNAUTHORIZED"
    assert len(hub.requests) == 1


async def test_retries_rate_limits_and_server_errors(hub: FakeHub) -> None:
    hub.fail_next["v1/curriculum/keystages"] = deque([429, 503])
    client = HubClient(**hub.client_kwargs(), max_retries=3)
    try:
        stages = await client.list_key_stages()
    finally:
        await client.aclose()
    assert len(stages) == 2
    assert len(hub.requests) == 3


async def test_gives_up_after_max_retries(hub: FakeHub) -> None:
    hub.fail_next["v1/curriculum/keystages"] = deque([500, 500, 500])
    client = HubClient(**hub.client_kwargs(), max_retries=2)
    try:
        with pytest.raises(HubError) as info:
            await client.list_key_stages()
    finally:
        await client.aclose()
    assert info.value.code == "HUB_UNAVAILABLE"
    assert info.value.details == {"path": "v1/curriculum/keystages", "status": 500}
    assert len(hub.requests) == 3


async def test_transport_failures_are_retried_then_reported() -> None:
    calls = 0

    def flaky(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls < 3:
            raise httpx.ConnectError("refused", request=request)
        return httpx.Response(200, json=[{"code": "KS1", "name": "Key Stage 1"}])

    client = HubClient(
        "https://hub.test/api",
        "k",
        transport=httpx.MockTransport(flaky),
        backoff_base_seconds=0,
        backoff_max_seconds=0,
    )
    try:
        stages = await client.list_key_stages()
    finally:
        await client.aclose()
    assert [s.code for s in stages] == ["KS1"]
    assert calls == 3


async def test_bad_bodies_are_reported_not_crashed() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("keystages"):
            return httpx.Response(200, text="<html>maintenance</html>")
        return httpx.Response(200, json={"data": [{"title": "no id here"}]})

    client = HubClient("https://hub.test/api", "k", transport=httpx.MockTransport(handler))
    try:
        with pytest.raises(HubResponseError):
            await client.list_key_stages()
        with pytest.raises(HubResponseError) as info:
            await client.list_subjects("KS4", "Year 10")
        assert info.value.details == {"keys": ["title"]}
    finally:
        await client.aclose()


def test_unwrap_list_accepts_the_common_envelopes() -> None:
    assert unwrap_list([{"a": 1}]) == [{"a": 1}]
    assert unwrap_list({"data": [{"a": 1}]}) == [{"a": 1}]
    assert unwrap_list({"items": [{"a": 1}], "total": 1}) == [{"a": 1}]
    assert unwrap_list({"data": {"items": [{"a": 1}]}}) == [{"a": 1}]
    # Strings become code/name records (key stages, years); other scalars are dropped.
    assert unwrap_list({"data": ["KS1", " KS2 ", 7, None, {"a": 1}]}) == [
        {"code": "KS1", "name": "KS1"},
        {"code": "KS2", "name": "KS2"},
        {"a": 1},
    ]
    with pytest.raises(HubResponseError):
        unwrap_list({"message": "nothing here"})


async def test_paginate_walks_pages_until_a_short_page(hub: FakeHub) -> None:
    hub.tree["resources"] = [{"id": i, "title": f"r{i}"} for i in range(1, 8)]
    client = HubClient(**hub.client_kwargs())
    try:
        items = [item async for item in client.paginate("v1/resources", page_size=3)]
    finally:
        await client.aclose()
    assert [i["id"] for i in items] == [1, 2, 3, 4, 5, 6, 7]
    pages = [p["page"] for path, p in hub.requests if path == "v1/resources"]
    assert pages == ["1", "2", "3"]


async def test_paginate_honours_total_pages_in_the_envelope() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        page = int(request.url.params["page"])
        return httpx.Response(
            200, json={"data": [{"id": page}], "meta": {"page": page, "totalPages": 2}}
        )

    client = HubClient("https://hub.test/api", "k", transport=httpx.MockTransport(handler))
    try:
        items = [item async for item in client.paginate("v1/resources", page_size=1)]
    finally:
        await client.aclose()
    assert [i["id"] for i in items] == [1, 2]


async def test_fetch_curriculum_builds_the_full_snapshot(hub: FakeHub) -> None:
    client = HubClient(**hub.client_kwargs())
    try:
        snapshot = await fetch_curriculum(client)
    finally:
        await client.aclose()

    assert snapshot.totals() == {
        "key_stages": 2,
        "year_groups": 3,
        "subjects": 3,
        "units": 5,
        "topics": 7,
        "availability": 5 + 6,  # subject edges + unit edges
    }
    assert ("KS4", "GCSE", 15, None) in snapshot.edges
    assert ("KS4", "GCSE", 15, 88) in snapshot.edges
    assert ("KS3", "Year 8", 9, 300) in snapshot.edges  # unit 300 is offered in two years
    assert snapshot.topics[431].unit_id == 88
    assert snapshot.year_groups["GCSE"].key_stage_code == "KS4"
    # One request per tree node visited: 1 + 2 + 3 + 5 + 5 (topics once per distinct unit).
    assert snapshot.requests == 16
    assert len(hub.requests) == 16


async def test_fetch_refuses_an_empty_level(hub: FakeHub) -> None:
    hub.remove_key_stages()
    client = HubClient(**hub.client_kwargs())
    try:
        with pytest.raises(HubResponseError) as info:
            await fetch_curriculum(client)
    finally:
        await client.aclose()
    assert info.value.details["empty"] == ["key_stages", "subjects", "topics"]


@pytest.mark.asyncio
async def test_list_resources_walks_every_page_because_the_hub_caps_the_page_size() -> None:
    """``limit`` is capped at 100 hub-side, so one request is under 4% of the curriculum (#399).

    Recorded 2026-10-23: asking for 500 returns 100 and an envelope saying ``totalPages: 26``.
    The index was mirroring that first page and calling it the whole hub.
    """
    pages: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        page = int(request.url.params["page"])
        pages.append(page)
        # However large a limit is asked for, the hub answers with at most a hundred.
        assert int(request.url.params["limit"]) <= 100
        start = (page - 1) * 100
        return httpx.Response(
            200,
            json={
                "data": [{"id": start + n, "title": f"R{start + n}"} for n in range(100)],
                "total": 250,
                "totalPages": 3,
            },
        )

    client = HubClient("https://hub.test/api", "k", transport=httpx.MockTransport(handler))
    items = await client.list_resources()
    await client.aclose()

    assert pages == [1, 2, 3]
    assert len(items) == 300
    assert items[0]["id"] == 0
    assert items[-1]["id"] == 299


@pytest.mark.asyncio
async def test_a_resource_published_mid_walk_is_not_mirrored_twice() -> None:
    """The hub orders newest first, so a publish during a walk repeats a row on the next page."""

    def handler(request: httpx.Request) -> httpx.Response:
        page = int(request.url.params["page"])
        # Page 2 overlaps page 1 by one row, as it would if something were inserted at the top.
        ids = range(0, 100) if page == 1 else range(99, 199)
        return httpx.Response(
            200,
            json={"data": [{"id": n} for n in ids], "total": 199, "totalPages": 2},
        )

    client = HubClient("https://hub.test/api", "k", transport=httpx.MockTransport(handler))
    items = await client.list_resources()
    await client.aclose()

    assert len({item["id"] for item in items}) == len(items) == 199


@pytest.mark.asyncio
async def test_list_resources_stops_at_the_cap_rather_than_paging_for_ever() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        page = int(request.url.params["page"])
        start = (page - 1) * 100
        # No totalPages, and every page is full: without the cap this never ends.
        return httpx.Response(200, json={"data": [{"id": start + n} for n in range(100)]})

    client = HubClient("https://hub.test/api", "k", transport=httpx.MockTransport(handler))
    items = await client.list_resources(max_items=250)
    await client.aclose()

    assert len(items) == 250


@pytest.mark.asyncio
async def test_a_row_count_outranks_a_contradictory_total_pages() -> None:
    """Recorded live: a full page of 100 answered with ``totalPages: 1`` beside ``total: 2564``.

    Believing the flag mirrored 100 of 2,564 resources and reported success. ``total`` and
    ``limit`` cannot disagree with the rows just sent, so they decide.
    """
    pages: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        page = int(request.url.params["page"])
        pages.append(page)
        start = (page - 1) * 100
        return httpx.Response(
            200,
            json={
                "data": [{"id": start + n} for n in range(100)],
                "total": 250,
                "limit": 100,
                "page": page,
                "totalPages": 1,  # the field that lied
            },
        )

    client = HubClient("https://hub.test/api", "k", transport=httpx.MockTransport(handler))
    items = await client.list_resources()
    await client.aclose()

    # The point: it did not believe "one page" and stop at 100.
    assert pages == [1, 2, 3]
    assert len(items) == 300
