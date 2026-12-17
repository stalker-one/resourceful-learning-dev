"""HTTP surface of ``flashcards`` (mounted at ``/tools/flashcards``).

``POST /generate`` answers with a deck of cards for one curriculum position. The answers are on
the cards, and that is fine — a flashcard is self-marked, so there is nothing to withhold from the
browser the way the quiz withholds a `correctIndex`.

No database. The server places the Resource Hub topic through this engine's ``/curriculum``
read API and sends the names (#937), so there is nothing here to look up.
"""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.core.auth import CurrentUser
from app.core.llm import LlmService, get_llm
from app.core.render.imagery.cover import build_cover_source, cover_subject
from app.tools.flashcards import catalogue, service
from app.tools.flashcards.schemas import CatalogueDeck, CataloguePage, DeckBatch, DeckInput

log = logging.getLogger(__name__)

router = APIRouter()


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": service.KEY, "version": request.app.state.tools.specs[service.KEY].version}


async def cover_key_for(settings: object, labels: object) -> str | None:
    """This topic's cover, generating it the first time anybody asks (#994).

    The same picture a worksheet on this topic gets: one key, one generation, two tools. Returns
    None for every failure there is, and the deck keeps its drawn motif.
    """
    key = getattr(settings, "gemini_api_key", None)
    if key is None or not getattr(settings, "pictures_enabled", False):
        return None

    from google import genai

    source = build_cover_source(settings, genai.Client(api_key=key.get_secret_value()))
    if source is None:
        return None
    # The unit when there is no topic (#1020): a cover generated for an empty string is a
    # picture of the subject in general, which is the same picture for every unit in it.
    topic = getattr(labels, "topic", "") or getattr(labels, "unit", "")
    subject = cover_subject(topic, labels.subject)  # type: ignore[attr-defined]
    path = await source.ensure(subject, context=labels.subject)  # type: ignore[attr-defined]
    return source.key_for(subject) if path is not None else None


@router.post("/generate", response_model=DeckBatch, response_model_by_alias=True)
async def generate(
    payload: DeckInput,
    user: CurrentUser,
    request: Request,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> DeckBatch:
    # The seeded pool lives in this engine's database (#1002); a topic that has one answers
    # from it without a model call. No database configured simply means no pool.
    database = getattr(request.app.state, "db", None)
    if database is not None and payload.topic_id is not None:
        async with database.session() as db_session:
            batch = await service.build_deck(llm, payload, session=db_session)
    else:
        batch = await service.build_deck(llm, payload)
    # A decoration on a finished deck. Nothing about it may destroy the deck.
    try:
        if batch.cover_key is None:
            batch.cover_key = await cover_key_for(request.app.state.settings, payload.labels)
    except Exception:  # pragma: no cover - a cover is never worth failing a deck for
        log.exception("cover generation failed; the deck keeps its drawn motif")
    return batch


@router.get("/catalogue", response_model=CataloguePage, response_model_by_alias=True)
async def browse(
    request: Request,
    user: CurrentUser,
    key_stage: Annotated[str | None, Query(alias="keyStage")] = None,
    year_group: Annotated[str | None, Query(alias="yearGroup")] = None,
    subject: str | None = None,
    limit: int = 24,
) -> CataloguePage:
    """The pre-built decks already waiting in the pool (#1009).

    Reads the pool; writes nothing and generates nothing. With no database configured there is no
    pool, which is an empty shelf rather than an error — the page simply shows nothing to explore.
    """
    database = getattr(request.app.state, "db", None)
    if database is None:
        return CataloguePage()

    async with database.session() as db_session:
        found = await catalogue.browse(
            db_session,
            key_stage=key_stage,
            year_group=year_group,
            subject=subject,
            limit=limit,
        )

    return CataloguePage(
        decks=[
            CatalogueDeck(
                topic_id=entry.topic_id,
                key_stage=entry.key_stage,
                year_group=entry.year_group,
                subject=entry.subject,
                unit=entry.unit,
                topic=entry.topic,
                cards=entry.cards,
                cover_key=entry.cover_key,
            )
            for entry in found
        ]
    )


__all__ = ["router"]
