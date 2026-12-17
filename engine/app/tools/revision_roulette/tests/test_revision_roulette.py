"""``revision-roulette``: what the wheel can land on, how it is weighted, what each spin asks for,
and that the "Did you know?" line is cached rather than generated while the learner waits
(``-m db`` uses the migrated database with the fake hub mirror)."""

from __future__ import annotations

import asyncio
import random
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings
from tests.hub_fake import FakeHub

from app.core.auth import UserContext
from app.core.db import Database
from app.core.llm import FakeProvider, LlmService
from app.hub.client import HubClient
from app.hub.sync import CurriculumSync
from app.main import create_app
from app.tools.revision_roulette import service
from app.tools.revision_roulette.models import RouletteBlurbRow, read_blurb, write_blurb
from app.tools.revision_roulette.prompts import BLURB_VERSION
from app.tools.revision_roulette.schemas import SpinInput

HEADERS = {"x-service-secret": TEST_SECRET}
USER = {"x-user-context": '{"user_id": "u1", "role": "student", "school_id": "s1"}'}
WEAK_USER = {
    "x-user-context": '{"user_id": "u2", "role": "student", "school_id": "s1", '
    '"weak_topic_ids": [828]}'
}

# The fake hub tree: KS3 Year 7 has Biology (13) with UNIT 1: Cells → topics 827, 828.
BIOLOGY = 13
MATHS = 9
KS3_Y7 = {"keyStage": "KS3", "yearGroup": "Year 7"}


def candidate(topic_id: int, name: str = "A topic") -> service.Candidate:
    return service.Candidate(
        topic_id=topic_id,
        topic_name=name,
        unit_id=173,
        unit_name="UNIT 1: Cells",
        subject_id=BIOLOGY,
        subject_name="Biology",
        objectives=("Describe the seven life processes",),
    )


# --- weighting and composition (no database) ------------------------------------------------


def test_a_weak_topic_outweighs_a_fresh_one_and_a_recent_one() -> None:
    weak, _ = service.weigh(candidate(1), weak={1}, recent=set())
    fresh, _ = service.weigh(candidate(2), weak=set(), recent=set())
    recent, _ = service.weigh(candidate(3), weak=set(), recent={3})
    assert weak > fresh > recent
    # Weak beats recent by enough that a revisit is not a coin toss.
    assert weak / recent > 10


def test_the_draw_follows_the_weights_and_explains_itself() -> None:
    pool = [candidate(1, "Weak topic"), candidate(2, "Fresh topic"), candidate(3, "Recent topic")]
    rng = random.Random(7)  # noqa: S311 — a test needs a repeatable draw, not a secure one
    picks = [service.choose(pool, weak={1}, recent={3}, rng=rng) for _ in range(400)]
    counts = {c.topic_id: 0 for c in pool}
    for chosen, _ in picks:
        counts[chosen.topic_id] += 1
    assert counts[1] > counts[2] > counts[3]
    reasons = {chosen.topic_id: reason for chosen, reason in picks}
    assert "getting this one wrong" in reasons[1]
    assert "not practised this one yet" in reasons[2]
    assert "practised this recently" in reasons[3]


def test_an_empty_pool_is_refused_rather_than_guessed() -> None:
    with pytest.raises(service.RouletteNoTopicsError):
        service.choose([], weak=set(), recent=set())


@pytest.mark.parametrize(
    ("minutes", "kind", "activity_type"),
    [
        (5, "5 questions", "test-me"),
        (10, "solve a problem", "test-me"),
        (20, "explain a concept", "worksheet"),
    ],
)
def test_each_duration_gets_a_task_that_opens_a_real_page(
    minutes: int, kind: str, activity_type: str
) -> None:
    request = SpinInput.model_validate({"subjectIds": [BIOLOGY], "minutes": minutes, **KS3_Y7})
    # A seed with no mystery challenge, so the duration mapping is what is under test.
    task = service.compose_task(candidate(827), request, random.Random(3))  # noqa: S311
    assert task.kind == kind
    assert task.minutes == minutes
    assert task.activity.type == activity_type
    assert task.activity.url.startswith(("/test-me?", "/worksheets/new?"))
    # Every link carries the whole curriculum position, so the tool opens ready to go.
    for part in ["keyStage=KS3", "yearGroup=Year 7", "subjectId=13", "unitId=173", "topicId=827"]:
        assert part in task.activity.url


def test_a_mystery_challenge_still_links_somewhere_real() -> None:
    request = SpinInput.model_validate({"subjectIds": [BIOLOGY], "minutes": 5, **KS3_Y7})
    tasks = [
        service.compose_task(candidate(827), request, random.Random(seed))  # noqa: S311
        for seed in range(40)
    ]
    mystery = [t for t in tasks if t.kind == "mystery challenge"]
    assert mystery, "a mystery challenge should come up sometimes"
    assert all(t.activity.url.startswith("/test-me?") for t in mystery)
    assert all("mystery" in t.blurb.lower() for t in mystery)


# --- against the mirror -------------------------------------------------------------------------


@pytest.fixture
def seeded_url(migrated_url: str) -> str:
    async def seed() -> None:
        database = Database(migrated_url)
        client = HubClient(**FakeHub().client_kwargs())
        try:
            async with database.session() as session:
                await session.execute(RouletteBlurbRow.__table__.delete())
                await session.commit()
            await CurriculumSync(client, database).run(trigger="manual")
        finally:
            await client.aclose()
            await database.dispose()

    asyncio.run(seed())
    return migrated_url


@pytest.mark.db
def test_candidates_come_from_the_mirror_for_that_year(seeded_url: str) -> None:
    async def run() -> None:
        database = Database(seeded_url)
        try:
            async with database.session() as session:
                request = SpinInput.model_validate(
                    {"subjectIds": [BIOLOGY, MATHS], "minutes": 5, **KS3_Y7}
                )
                pool = await service.candidates(session, request)
                assert pool, "the fake hub tree has KS3 Year 7 topics"
                assert {c.subject_id for c in pool} <= {BIOLOGY, MATHS}
                assert {c.topic_id for c in pool} >= {827, 828, 1001}

                # A topic already spun in this sitting is not offered again.
                without = await service.candidates(
                    session,
                    SpinInput.model_validate(
                        {
                            "subjectIds": [BIOLOGY, MATHS],
                            "minutes": 5,
                            "excludeTopicIds": [827, 828],
                            **KS3_Y7,
                        }
                    ),
                )
                assert 827 not in {c.topic_id for c in without}
                assert 828 not in {c.topic_id for c in without}

                # Another year of the same subject is not in the pool.
                other_year = await service.candidates(
                    session,
                    SpinInput.model_validate(
                        {
                            "subjectIds": [BIOLOGY],
                            "minutes": 5,
                            "keyStage": "KS4",
                            "yearGroup": "GCSE",
                        }
                    ),
                )
                assert {c.topic_id for c in other_year} & {827, 828} == set()
        finally:
            await database.dispose()

    asyncio.run(run())


@pytest.mark.db
def test_a_spin_never_waits_for_the_model_and_reuses_a_cached_blurb(seeded_url: str) -> None:
    async def run() -> None:
        database = Database(seeded_url)
        provider = FakeProvider()
        llm = LlmService(provider)
        try:
            async with database.session() as session:
                request = SpinInput.model_validate(
                    {"subjectIds": [BIOLOGY], "minutes": 5, **KS3_Y7}
                )
                user = UserContext(user_id="u", role="student", school_id="s", weak_topic_ids=[828])
                result, chosen, needs_blurb = await service.spin(session, request, user)
                assert provider.calls == []  # nothing generated while the learner waited
                assert needs_blurb is True
                assert result.did_you_know  # a line built from the curriculum in the meantime
                assert result.task.activity.url

                # The background top-up fills the cache; the next spin reads it.
                provider.queue_text("Cells were named after monastery rooms by Robert Hooke.")
                await service.warm_blurb(session, llm, chosen, "KS3")
                assert await read_blurb(session, chosen.topic_id, BLURB_VERSION) is not None

                # Spin again with every other topic excluded, so the cached one is what comes up.
                others = [
                    c.topic_id
                    for c in await service.candidates(session, request)
                    if c.topic_id != chosen.topic_id
                ]
                same_topic = request.model_copy(update={"exclude_topic_ids": others})
                again, same, missing = await service.spin(session, same_topic, user)
                assert same.topic_id == chosen.topic_id
                assert missing is False
                assert again.did_you_know.startswith("Cells were named after")
                assert provider.pending == 0
        finally:
            await database.dispose()

    asyncio.run(run())


@pytest.mark.db
def test_a_second_writer_does_not_fight_over_a_cached_blurb(seeded_url: str) -> None:
    async def run() -> None:
        database = Database(seeded_url)
        try:
            async with database.session() as session:
                for text in ["First line.", "Second line."]:
                    await write_blurb(
                        session,
                        topic_id=827,
                        prompt_version=BLURB_VERSION,
                        blurb=text,
                        model="fake",
                    )
                assert await read_blurb(session, 827, BLURB_VERSION) == "First line."
        finally:
            await database.dispose()

    asyncio.run(run())


# --- routes ---------------------------------------------------------------------------------


@pytest.fixture
def client(seeded_url: str) -> Iterator[tuple[TestClient, FakeProvider]]:
    settings = make_settings(
        database_url=seeded_url, features_enabled="revision-roulette", llm_provider="fake"
    )
    app = create_app(settings)
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


@pytest.mark.db
def test_spin_route(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    assert test_client.get("/tools/revision-roulette/info", headers=HEADERS).json() == {
        "tool": "revision-roulette",
        "version": "0.1.0",
    }

    provider.queue_text("Chloroplasts make a plant cell green.")
    body = {"subjectIds": [BIOLOGY], "minutes": 5, **KS3_Y7}
    res = test_client.post("/tools/revision-roulette/spin", json=body, headers={**HEADERS, **USER})
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["subjectId"] == BIOLOGY
    assert payload["topicId"] in {827, 828, 840}
    assert payload["task"]["kind"] in {"5 questions", "mystery challenge"}
    assert payload["task"]["activity"]["url"].startswith("/test-me?")
    assert payload["didYouKnow"]
    assert payload["reason"]

    # A weak topic is what the wheel keeps landing on when the learner has one. The draw is
    # weighted, not rigged, so this asks for it to come up at all rather than every time.
    landed = {
        test_client.post(
            "/tools/revision-roulette/spin", json=body, headers={**HEADERS, **WEAK_USER}
        ).json()["topicId"]
        for _ in range(10)
    }
    assert 828 in landed

    # No subjects with any content, and the auth guards.
    empty = test_client.post(
        "/tools/revision-roulette/spin",
        json={"subjectIds": [99999], "minutes": 5, **KS3_Y7},
        headers={**HEADERS, **USER},
    )
    assert empty.status_code == 422
    assert empty.json()["error"]["code"] == "ROULETTE_NO_TOPICS"
    assert test_client.post("/tools/revision-roulette/spin", json=body).status_code == 401
    assert (
        test_client.post("/tools/revision-roulette/spin", json=body, headers=HEADERS).status_code
        == 401
    )


# --- the year group the spin landed in (#400) -----------------------------------------------


def test_a_spin_without_a_chosen_year_still_names_the_year_it_landed_in() -> None:
    """Test Me opened with every field filled in except Year, and Year is the one that blocked.

    Picking a year before spinning is optional (#282), so `request.year_group` is usually
    empty. The wheel still lands on a real unit, and the mirror knows which year that unit is
    published under.
    """
    landed = service.Candidate(
        topic_id=1096,
        topic_name="2. Geometric sequences",
        unit_id=214,
        unit_name="UNIT 5: Sequences",
        subject_id=MATHS,
        subject_name="Maths",
        objectives=(),
        year_group="Year 9",
    )
    request = service.SpinInput(subject_ids=[MATHS], minutes=10, key_stage="KS3")
    assert request.year_group == ""

    task = service.compose_task(landed, request)

    assert "yearGroup=Year 9" in task.activity.url
    assert "keyStage=KS3" in task.activity.url
    assert "topicId=1096" in task.activity.url
    assert "unitId=214" in task.activity.url


def test_a_candidate_with_no_year_on_it_falls_back_to_the_one_asked_for() -> None:
    """`candidates()` is where the two sources are reconciled; this is only its safety net.

    A spin that named a year has already been filtered to that year, so a candidate built by
    `candidates()` carries it. A candidate built any other way may not, and the request is then
    the better answer than nothing.
    """
    unlabelled = service.Candidate(
        topic_id=1,
        topic_name="A topic",
        unit_id=2,
        unit_name="A unit",
        subject_id=MATHS,
        subject_name="Maths",
        objectives=(),
    )
    request = service.SpinInput(
        subject_ids=[MATHS], minutes=5, key_stage="KS3", year_group="Year 8"
    )
    assert "yearGroup=Year 8" in service.compose_task(unlabelled, request).activity.url


def test_a_topic_with_no_year_on_record_drops_the_parameter_rather_than_sending_a_blank() -> None:
    bare = service.Candidate(
        topic_id=1,
        topic_name="A topic",
        unit_id=2,
        unit_name="A unit",
        subject_id=MATHS,
        subject_name="Maths",
        objectives=(),
    )
    request = service.SpinInput(subject_ids=[MATHS], minutes=5, key_stage="KS3")
    url = service.compose_task(bare, request).activity.url
    assert "yearGroup" not in url
    assert "keyStage=KS3" in url


def test_the_twenty_minute_worksheet_link_carries_the_year_too() -> None:
    """Both links are built from the same query, so neither should be missing the year."""
    landed = service.Candidate(
        topic_id=1096,
        topic_name="2. Geometric sequences",
        unit_id=214,
        unit_name="UNIT 5: Sequences",
        subject_id=MATHS,
        subject_name="Maths",
        objectives=(),
        year_group="Year 9",
    )
    request = service.SpinInput(subject_ids=[MATHS], minutes=20, key_stage="KS3")
    task = service.compose_task(landed, request)
    assert task.activity.type == "worksheet"
    assert "yearGroup=Year 9" in task.activity.url


@pytest.mark.db
def test_the_year_lookup_labels_the_pool_without_enlarging_it(seeded_url: str) -> None:
    """The availability lookup must not become a second way onto the wheel (#400).

    A unit published under two key stages has two availability rows. Joining that into the
    candidate query would list its topics twice and quietly double their chance of coming up,
    so the year is fetched separately and only labels what the pool already decided.
    """

    async def run() -> None:
        database = Database(seeded_url)
        try:
            async with database.session() as session:
                request = SpinInput.model_validate(
                    {"subjectIds": [BIOLOGY, MATHS], "minutes": 5, **KS3_Y7}
                )
                pool = await service.candidates(session, request)
                topic_ids = [c.topic_id for c in pool]
                assert len(topic_ids) == len(set(topic_ids)), "a topic is on the wheel twice"

                # And a spin that named no year still knows which year each topic sits in.
                unasked = await service.candidates(
                    session,
                    SpinInput.model_validate(
                        {"subjectIds": [BIOLOGY, MATHS], "minutes": 5, "keyStage": "KS3"}
                    ),
                )
                unasked_ids = [c.topic_id for c in unasked]
                assert len(unasked_ids) == len(set(unasked_ids))
                assert any(c.year_group for c in unasked), (
                    "no candidate learned its year from the mirror"
                )

                # And a spin that did name a year carries that year, not a second opinion.
                assert {c.year_group for c in pool} == {"Year 7"}
        finally:
            await database.dispose()

    asyncio.run(run())
