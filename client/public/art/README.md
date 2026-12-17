# Artwork

Every illustration the product asks for, in one place, with a placeholder standing in until the
real thing arrives. Screens reference these paths, so replacing a file is the whole handover —
no code changes, no rebuild of a component.

Reference mockups: `docs/design/2026-09-24-client/`.

## What is here

| Path | Used by | Status |
|------|---------|--------|
| `mascot/thumbs-up.svg` | Worksheet Builder rail, KS1/KS2 worksheet headers | placeholder |
| `mascot/encouraging.svg` | Test Me runner, worksheet headers | placeholder |
| `mascot/celebrating.svg` | Worksheet footers | placeholder |
| `mascot/celebrating.png` | Skill Quest quiz Well done screen | 3-D mascot |
| `mascot/encouraging.png` | Skill Quest quiz Keep going screen | 3-D mascot |
| `mascot/trophy.png` | Skill Quest quiz results trophy | 3-D trophy |
| `tools/toolkit.svg` | Tools & Games hero | placeholder |
| `tools/worksheet.svg` | Worksheet Builder card | placeholder |
| `tools/wheel.svg` | Revision Roulette card and overview | placeholder |
| `tools/quiz.svg` | Test Me card | placeholder |
| `tools/timetable.svg` | Tutor Session Planner card (photo is `/images/tools/tution-planner.jpeg`) | placeholder |
| `tools/flashcards.svg` | Flashcard Maker card (photo is `/images/tools/flashcard.jpeg`) | placeholder |
| `tools/monster.svg` | Beat the Monster card (photo is `/images/tools/beat-monster-new.jpeg`) | placeholder |
| `tools/riddles.svg` | Riddles card (photo is `/images/tools/riddles-image.jpeg`) | placeholder |

Worksheet figures (counters, ten frames, fraction bars and circles, number lines, arrays, clocks,
shapes) are **not** files: the engine draws them as inline SVG in `engine/app/core/render/figures.py`,
so a printed worksheet can never show a missing image. Reward and self-check artwork (star,
trophy, three faces) is drawn the same way in `engine/app/core/render/icons.py`.

## Replacing a placeholder

1. Keep the path and the file name; SVG is preferred, PNG at 2× is acceptable for 3-D renders.
2. Keep the aspect ratio in the table below; the screens size by width and let height follow.
3. Delete nothing else — a screen referencing a missing file shows a gap, not an error.

| Group | Aspect | Notes |
|-------|--------|-------|
| `mascot/*` | 3:4 portrait | Transparent background, no drop shadow baked in |
| `tools/*` | 4:3 landscape | Readable at 160px wide on a phone |

## What still has to come from the client

The placeholders here are geometric stand-ins drawn in-house. The finished set — the 3-D mascot
in its three poses and the eight tool illustrations in the reference mockups — is design work,
not engineering, and is what #201 is waiting on.
