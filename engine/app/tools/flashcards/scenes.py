"""Generate the study screen's background scenes, once (#1021).

    docker compose exec engine python -m app.tools.flashcards.scenes --out /app/media/scenes
    docker compose exec engine python -m app.tools.flashcards.scenes --only ks1-maths

These are **not** generated at runtime and never will be. A background belongs to a key stage and
a subject, not to a learner or a deck, so there are sixteen of them in total: generated here,
copied into the client's static files, and served like any other asset. The alternative — a
generation behind every study session — would cost money per page view for a picture that is the
same picture every time.

The drawn SVG scene stays as the fallback. A missing file is a page that looks like it did
yesterday, not a hole.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.core.settings import get_settings

#: Wide, because it sits behind a card across the full width of the screen.
SIZE_NOTE = (
    "A wide landscape illustration, 16:9, with the middle third kept simple and uncluttered."
)

#: The house style, from the team's mock-ups: soft 3D-ish shapes, high colour, no hard edges.
BASE_STYLE = (
    "ABSOLUTELY NO TEXT OF ANY KIND IN THE IMAGE. No words, no letters, no numbers, no captions, "
    "no labels, no signs, no writing on any object, no watermark, no logo. Purely pictorial. "
    "A soft, friendly background illustration for a children's learning app. Smooth rounded "
    "shapes, gentle depth and soft shadows, clean and uncluttered, high-key colour. "
)

#: The middle of the frame is where the question card sits, so nothing may compete with it there.
COMPOSITION = (
    "The centre of the image must stay almost empty and very pale so dark text can be read over "
    "it. Put every element around the edges: the lower left and lower right corners, and the top. "
    "Nothing busy in the middle. "
)


@dataclass(frozen=True)
class Scene:
    """One background: which key stage and subject it is for, and what is in it."""

    key_stage: str
    subject: str
    prompt: str

    @property
    def name(self) -> str:
        return f"{self.key_stage}-{self.subject}"


#: What each key stage's scene feels like. Younger is warmer, busier and has a character in it;
#: older is calm and empty, because a sixteen-year-old revising does not want a cartoon.
_BANDS = {
    "ks1": (
        "Bright and playful, for a five to seven year old. A friendly cartoon child in the lower "
        "left corner, smiling, drawn in a soft 3D style. Fluffy clouds and a sun at the top, "
        "rolling hills along the bottom. ",
    ),
    "ks2": (
        "Bright and cheerful, for an eight to eleven year old. Soft rolling waves of colour, a "
        "few simple props in the lower corners, no characters. ",
    ),
    "ks3": (
        "Calm and tidy, for a twelve to fourteen year old. Gentle waves of soft colour, one or "
        "two restrained props in the lower corners, no characters, nothing childish. ",
    ),
    "gcse": (
        "Calm, serious and quiet, for a teenager revising. Very soft gradient waves in muted "
        "tones, almost nothing else. No characters. ",
    ),
}

#: What each subject's scene is made of. Objects, never symbols that could be read as text.
_SUBJECTS = {
    "maths": (
        "A sky-blue and white palette. Props: coloured counting blocks, a ruler, a set "
        "square, an abacus. "
    ),
    "english": (
        "A lilac and soft purple palette. Props: a stack of books, pencils in a pot, an "
        "open notebook. "
    ),
    "science": (
        "A fresh green and teal palette. Props: a round flask, a leaf, a magnifying glass. "
    ),
    "general": (
        "A warm blue and violet palette. Props: a stack of books, a pencil, a paper plane. "
    ),
}


def catalogue() -> list[Scene]:
    """Every scene there is: four key stages by four subjects."""
    return [
        Scene(
            key_stage=stage,
            subject=subject,
            prompt=BASE_STYLE + band[0] + look + COMPOSITION + SIZE_NOTE,
        )
        for stage, band in _BANDS.items()
        for subject, look in _SUBJECTS.items()
    ]


async def draw(client: Any, model: str, scene: Scene, out: Path) -> bool:
    """One image, written to `out`. Returns whether anything was written."""
    from google.genai import types

    response = await asyncio.to_thread(
        client.models.generate_content,
        model=model,
        contents=scene.prompt,
        config=types.GenerateContentConfig(response_modalities=["IMAGE"]),
    )

    for candidate in response.candidates or []:
        for part in candidate.content.parts or []:
            blob = getattr(getattr(part, "inline_data", None), "data", None)
            if not blob:
                continue
            # Whatever the model returns is what is written; the extension is decided by the
            # bytes, not assumed, because this is exactly how the covers broke (#1002).
            kind = "png" if blob[:8] == bytes.fromhex("89504e470d0a1a0a") else "jpg"
            path = out / f"{scene.name}.{kind}"
            await asyncio.to_thread(path.write_bytes, blob)
            print(f"  wrote {path.name} ({len(blob) // 1024} KB)")
            return True
    return False


async def run(args: argparse.Namespace) -> int:
    settings = get_settings()
    key = getattr(settings, "gemini_api_key", None)
    if key is None:
        print(
            "No GEMINI_API_KEY: this script generates images and cannot run without it.",
            file=sys.stderr,
        )
        return 2

    wanted = catalogue()
    if args.only:
        names = {name.strip() for name in args.only.split(",")}
        wanted = [scene for scene in wanted if scene.name in names]
        if not wanted:
            print(f"Nothing matches {args.only}.", file=sys.stderr)
            return 2

    out = Path(args.out)
    await asyncio.to_thread(out.mkdir, parents=True, exist_ok=True)

    if args.dry_run:
        for scene in wanted:
            print(f"{scene.name}: {scene.prompt[:90]}…")
        print(f"\nDry run: {len(wanted)} scenes, nothing generated and nothing spent.")
        return 0

    from google import genai

    client = genai.Client(api_key=key.get_secret_value())
    model = getattr(settings, "gemini_image_model", None) or "gemini-2.5-flash-image"

    done = failed = 0
    for index, scene in enumerate(wanted, start=1):
        print(f"[{index:>2}/{len(wanted)}] {scene.name}")
        try:
            if await draw(client, model, scene, out):
                done += 1
            else:
                failed += 1
                print("  no image came back")
        except Exception as exc:  # one bad scene must not end the run
            failed += 1
            print(f"  FAILED {type(exc).__name__}: {exc}")

    print(f"\n{done} written, {failed} failed, into {out}")
    return 1 if failed and not done else 0


def parse(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="python -m app.tools.flashcards.scenes",
        description="Generate the flashcard study screen's background scenes.",
    )
    parser.add_argument("--out", default="/app/media/scenes", help="Where to write them.")
    parser.add_argument("--only", help="Comma-separated names, e.g. ks1-maths,ks2-science.")
    parser.add_argument("--dry-run", action="store_true", help="List the work, spend nothing.")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    return asyncio.run(run(parse(argv)))


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())


__all__ = ["Scene", "catalogue", "main", "parse"]
