"""Fill the flashcard pool for the curriculum (#1002).

    docker compose exec engine python -m app.tools.flashcards.seed
    docker compose exec engine python -m app.tools.flashcards.seed --key-stage KS1 --year "Year 1"
    docker compose exec engine python -m app.tools.flashcards.seed --resume <run-id>

With no arguments it walks **every** key stage, year, subject, unit and topic the Resource Hub
mirror holds. With arguments it walks the slice you asked for — which is how you try it on one
year before committing the whole hub to it.

Why it is here and not in the server: the hub mirror is already in this database, so the walk is
a query rather than an API crawl, and the cards it writes land in the pool `build_deck` already
serves from. The server is not involved and does not change; a seeded topic simply opens without
a generation behind it.

**Every topic costs model calls** — one for the cards, one for the cover the first time any topic
needs that picture. `--dry-run` lists what would be done and spends nothing, and it is worth
running first on anything bigger than one year.

The run is recorded per topic, so it is resumable. That is not a nicety: the whole hub is
thousands of topics and hours of calls, it *will* be interrupted, and the only thing worse than
that is starting again.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import sys
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import Database
from app.core.llm import build_llm_service
from app.core.settings import get_settings
from app.hub.models import RhAvailability, RhKeyStage, RhSubject, RhTopic, RhUnit, RhYearGroup
from app.tools.flashcards import service
from app.tools.flashcards.models import SeedRun, SeedTopic, add_cards, pool_size
from app.tools.flashcards.schemas import DeckInput, DeckLabels

log = logging.getLogger("flashcards.seed")


@dataclass(frozen=True)
class Target:
    """One deck to seed, with everything the prompt needs already resolved.

    A deck is either one topic or a whole unit (#1040). `scope` says which, and `hub_id` is the
    id in that scope's own table — the hub numbers units and topics separately, so the id alone
    does not say what it points at. A unit deck has an empty `topic`, which is exactly what the
    generator already understands by "the whole unit" (#1020).
    """

    #: The id in `scope`'s table: a topic id, or a unit id.
    topic_id: int
    key_stage: str
    year_group: str
    subject: str
    unit: str
    topic: str
    scope: str = "topic"


async def find_targets(
    session: AsyncSession,
    *,
    key_stage: str | None,
    year: str | None,
    subject: str | None,
    limit: int | None,
    scope: str = "topic",
) -> list[Target]:
    """Every deck the mirror offers, narrowed by whatever was asked for.

    `scope` picks the grain: one deck per topic, or one per unit. A unit is offered to a
    (key stage, year) pair as a whole, so the unit walk is the same join with the topic dropped
    and the rows made distinct — which also makes it a few hundred decks rather than a few
    thousand.

    Driven from `rh_availability` rather than from topics directly: a unit exists once but is
    *offered* to particular (key stage, year) pairs, and a deck belongs to the year it is taught
    in. Walking topics alone would seed a Year 3 deck for a topic only Year 6 is taught.
    """
    stmt = (
        select(
            RhTopic.id,
            RhKeyStage.code,
            RhYearGroup.name,
            RhSubject.name,
            RhUnit.name,
            RhTopic.name,
            RhUnit.id,
        )
        .join(RhUnit, RhUnit.id == RhTopic.unit_id)
        .join(RhAvailability, RhAvailability.unit_id == RhUnit.id)
        .join(RhKeyStage, RhKeyStage.code == RhAvailability.key_stage_code)
        .join(RhYearGroup, RhYearGroup.code == RhAvailability.year_group_code)
        .join(RhSubject, RhSubject.id == RhAvailability.subject_id)
        .order_by(
            RhKeyStage.code,
            RhYearGroup.code,
            RhSubject.name,
            RhUnit.sort_order,
            RhTopic.sort_order,
        )
    )
    if key_stage:
        stmt = stmt.where(RhKeyStage.code.ilike(key_stage))
    if year:
        stmt = stmt.where(RhYearGroup.name.ilike(year))
    if subject:
        stmt = stmt.where(RhSubject.name.ilike(f"%{subject}%"))
    if limit and scope != "unit":
        # On a unit walk the limit is applied after the rows collapse, or it would cut the
        # topic rows and leave a handful of units.
        stmt = stmt.limit(limit)

    rows = (await session.execute(stmt)).all()
    if scope == "unit":
        # One deck per unit per (key stage, year, subject). The same unit is offered to more
        # than one year, and those are different decks; it also holds many topics, and those
        # collapse into one here.
        seen: dict[tuple[int, str, str, str], Target] = {}
        for row in rows:
            unit_id = int(row[6])
            key = (unit_id, row[1] or "", row[2] or "", row[3] or "")
            if key not in seen:
                seen[key] = Target(
                    topic_id=unit_id,
                    key_stage=row[1] or "",
                    year_group=row[2] or "",
                    subject=row[3] or "",
                    unit=row[4] or "",
                    # Empty on purpose: this is what the generator reads as "the whole unit".
                    topic="",
                    scope="unit",
                )
        return list(seen.values())[:limit] if limit else list(seen.values())

    return [
        Target(
            topic_id=int(row[0]),
            key_stage=row[1] or "",
            year_group=row[2] or "",
            subject=row[3] or "",
            unit=row[4] or "",
            topic=row[5] or "",
        )
        for row in rows
    ]


async def cover_for(settings: Any, target: Target) -> str | None:
    """This topic's cover, generated once and shared with every other piece on the topic."""
    key = getattr(settings, "gemini_api_key", None)
    if key is None or not getattr(settings, "pictures_enabled", False):
        return None
    from google import genai

    from app.core.render.imagery.cover import build_cover_source, cover_subject

    source = build_cover_source(settings, genai.Client(api_key=key.get_secret_value()))
    if source is None:
        return None
    subject = cover_subject(target.topic, target.subject)
    path = await source.ensure(subject, context=target.subject)
    return source.key_for(subject) if path is not None else None


async def seed_one(
    session: AsyncSession,
    llm: Any,
    settings: Any,
    target: Target,
    *,
    band: str,
    style: str,
    count: int,
    want_cover: bool,
    regenerate: bool = False,
) -> tuple[int, str | None]:
    """Generate and store one topic's cards. Returns (cards written, cover key).

    `regenerate` writes the topic again even when the pool already holds enough of it (#1040).

    Without it the only thing that makes the seeder redo work is the prompt version moving: the
    pool is looked up *at* `service.PROMPT_VERSION`, so cards written under an older prompt are
    invisible to this check and get written again. That is the right default — a run over the
    whole hub is thousands of model calls, and doing it twice by accident is expensive — but it
    leaves no way to say "the prompt is better now, write it all again" without a version bump.
    """
    if not regenerate:
        have = await pool_size(
            session,
            scope=target.scope,
            topic_id=target.topic_id,
            year_group=target.year_group,
            band=band,
            style=style,
            prompt_version=service.PROMPT_VERSION,
        )
        if have >= count:
            return 0, None

    batch = await service.build_deck(
        llm,
        DeckInput(
            labels=DeckLabels(
                key_stage=target.key_stage,
                year_group=target.year_group,
                subject=target.subject,
                unit=target.unit,
                topic=target.topic,
            ),
            # Filed under whichever id this deck is for, so `build_deck` reads and writes the
            # same pool the seeder does (#1040).
            topic_id=target.topic_id if target.scope == "topic" else None,
            unit_id=target.topic_id if target.scope == "unit" else None,
            count=count,
            difficulty=band,  # type: ignore[arg-type]
            style=style,  # type: ignore[arg-type]
        ),
    )

    cover = await cover_for(settings, target) if want_cover else None
    written = await add_cards(
        session,
        scope=target.scope,
        topic_id=target.topic_id,
        year_group=target.year_group,
        band=band,
        style=style,
        prompt_version=service.PROMPT_VERSION,
        model=batch.model,
        deck_title=batch.title,
        cover_key=cover,
        cards=[card.model_dump(by_alias=True) for card in batch.cards],
    )
    return written, cover


def line(done: int, total: int, target: Target, note: str) -> str:
    """One line per topic: a bar you can watch for an hour without losing your place."""
    width = 24
    filled = 0 if total == 0 else int(width * done / total)
    bar = "#" * filled + "." * (width - filled)
    place = f"{target.key_stage}/{target.year_group}/{target.subject}"
    return f"[{bar}] {done:>5}/{total:<5} {place:<34} {target.topic[:46]:<46} {note}"


async def run(args: argparse.Namespace) -> int:
    settings = get_settings()
    if not settings.database_url:
        print("No DATABASE_URL: the seeder writes to the engine's own database.", file=sys.stderr)
        return 2

    database = Database(str(settings.database_url))
    llm = build_llm_service(settings, db=database, metrics=None)
    if llm is None and not args.dry_run:
        print("No language model configured (set GEMINI_API_KEY).", file=sys.stderr)
        return 2

    async with database.session() as session:
        if args.resume:
            run_id = uuid.UUID(args.resume)
            seed_run = await session.get(SeedRun, run_id)
            if seed_run is None:
                print(f"No run {args.resume}.", file=sys.stderr)
                return 2
            pending = (
                await session.execute(
                    select(SeedTopic)
                    .where(SeedTopic.run_id == run_id, SeedTopic.status != "done")
                    .order_by(SeedTopic.updated_at)
                )
            ).scalars()
            targets = [
                Target(
                    row.topic_id,
                    row.key_stage,
                    row.year_group,
                    row.subject,
                    row.unit,
                    row.topic,
                )
                for row in pending
            ]
            print(f"Resuming {run_id}: {len(targets)} topics still to do.")
        else:
            targets = await find_targets(
                session,
                key_stage=args.key_stage,
                year=args.year,
                subject=args.subject,
                limit=args.limit,
                scope=args.scope,
            )
            seed_run = SeedRun(
                filters={
                    "keyStage": args.key_stage,
                    "year": args.year,
                    "subject": args.subject,
                    "limit": args.limit,
                    "band": args.band,
                    "style": args.style,
                    "count": args.count,
                },
                prompt_version=service.PROMPT_VERSION,
                topics_total=len(targets),
            )
            session.add(seed_run)
            await session.flush()
            for target in targets:
                session.add(
                    SeedTopic(
                        run_id=seed_run.id,
                        topic_id=target.topic_id,
                        key_stage=target.key_stage,
                        year_group=target.year_group,
                        subject=target.subject,
                        unit=target.unit,
                        topic=target.topic,
                    )
                )
            await session.commit()
            print(f"Run {seed_run.id}: {len(targets)} topics.")

        if args.dry_run:
            for index, target in enumerate(targets, start=1):
                print(line(index, len(targets), target, "would seed"))
            again = " (rewriting what is already there)" if args.regenerate else ""
            grain_said = "units" if args.scope == "unit" else "topics"
            print(
                f"\nDry run: {len(targets)} {grain_said}{again}, "
                "nothing generated and nothing spent."
            )
            return 0

        done = failed = cards_total = covers_total = 0
        for index, target in enumerate(targets, start=1):
            row = (
                await session.execute(
                    select(SeedTopic).where(
                        SeedTopic.run_id == seed_run.id, SeedTopic.topic_id == target.topic_id
                    )
                )
            ).scalars().first()
            try:
                written, cover = await seed_one(
                    session,
                    llm,
                    settings,
                    target,
                    band=args.band,
                    style=args.style,
                    count=args.count,
                    want_cover=not args.no_covers,
                    regenerate=args.regenerate,
                )
                cards_total += written
                covers_total += 1 if cover else 0
                done += 1
                if row is not None:
                    row.status = "done"
                    row.attempts += 1
                    row.cards_written = written
                    row.cover_key = cover
                    row.error = None
                    row.updated_at = datetime.now(UTC)
                note = f"{written} cards" + (" + cover" if cover else "")
            except Exception as exc:  # one bad topic must not end a run of thousands
                failed += 1
                if row is not None:
                    row.status = "failed"
                    row.attempts += 1
                    row.error = f"{type(exc).__name__}: {exc}"[:2000]
                    row.updated_at = datetime.now(UTC)
                note = f"FAILED {type(exc).__name__}"
                log.warning("seeding failed", extra={"topic": target.topic, "error": str(exc)})

            await session.commit()
            print(line(index, len(targets), target, note), flush=True)

        await session.execute(
            update(SeedRun)
            .where(SeedRun.id == seed_run.id)
            .values(
                status="finished",
                topics_done=done,
                topics_failed=failed,
                cards_written=cards_total,
                covers_written=covers_total,
                finished_at=datetime.now(UTC),
            )
        )
        await session.commit()

    print(
        f"\nRun {seed_run.id} finished: {done} done, {failed} failed, "
        f"{cards_total} cards, {covers_total} covers."
    )
    if failed:
        print(f"Re-run just the failures with:  --resume {seed_run.id}")
    return 1 if failed and not done else 0


def parse(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="python -m app.tools.flashcards.seed",
        description="Generate and store flashcards for Resource Hub topics.",
    )
    parser.add_argument("--key-stage", help="e.g. KS1. Omit for every key stage.")
    parser.add_argument("--year", help='e.g. "Year 1". Omit for every year.')
    parser.add_argument("--subject", help="Substring match, e.g. Maths.")
    parser.add_argument("--limit", type=int, help="Stop after this many topics.")
    parser.add_argument("--count", type=int, default=12, help="Cards per topic (default 12).")
    parser.add_argument("--band", default="mixed", choices=["foundation", "mixed", "higher"])
    parser.add_argument(
        "--style", default="mixed", choices=["mixed", "definitions", "recall", "formulae"]
    )
    parser.add_argument("--no-covers", action="store_true", help="Cards only; skip the pictures.")
    parser.add_argument("--dry-run", action="store_true", help="List the work, spend nothing.")
    parser.add_argument("--resume", help="Run id to carry on, doing only what is not done.")
    grain = parser.add_mutually_exclusive_group()
    grain.add_argument(
        "--topics",
        dest="scope",
        action="store_const",
        const="topic",
        help="One deck per topic (the default).",
    )
    grain.add_argument(
        "--units",
        dest="scope",
        action="store_const",
        const="unit",
        help="One deck per unit instead: fewer, broader decks.",
    )
    parser.set_defaults(scope="topic")
    parser.add_argument(
        "--regenerate",
        action="store_true",
        help="Write every topic again, even one the pool already holds enough of.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.WARNING, format="%(message)s")
    return asyncio.run(run(parse(argv)))


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())


__all__ = ["Target", "find_targets", "line", "main", "parse", "seed_one"]
