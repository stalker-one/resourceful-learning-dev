# Flashcard background scenes — the prompts

The study screen's background is a painted image chosen by **key stage and subject**. They are
static files in `client/public/images/scenes`, named `<stage>-<subject>.jpg`, and are never
generated at runtime — a background belongs to a key stage and a subject, not to a learner or a
deck, so generating one per study session would pay repeatedly for the same picture.

This page is the prompts, so the set can be redrawn or extended without reverse-engineering the
existing art.

## The rules every scene follows

Put these in every prompt, whatever the stage or subject:

> **ABSOLUTELY NO TEXT OF ANY KIND IN THE IMAGE.** No words, no letters, no numbers, no captions,
> no labels, no signs, no writing on any object, no watermark, no logo. The image must be purely
> pictorial.
>
> A wide landscape illustration, 16:9. The **centre must stay almost empty and very pale**, so
> dark text can be read over it — every element belongs around the edges: the lower-left and
> lower-right corners, and the top. Nothing busy in the middle.
>
> Soft rounded shapes, gentle depth, soft shadows, clean and uncluttered. No people's faces in
> close-up. Nothing frightening.

The no-text rule is first and said three ways on purpose. Asked once, politely, at the end of a
paragraph, the model ignored it and returned backgrounds with words across them.

## What changes with the key stage

| Stage | Feel | Character | Props |
|---|---|---|---|
| **KS1** (Reception–Y2) | Bright and playful, for a five to seven year old | **Yes** — one friendly cartoon child, lower left, smiling, soft 3-D style | Large, toy-like, in the lower right |
| **KS2** (Y3–Y6) | Bright and cheerful, for an eight to eleven year old | No | Simple, in the lower corners |
| **KS3** (Y7–Y9) | Calm and tidy, for a twelve to fourteen year old. Nothing childish | No | One or two, restrained |
| **KS4/5** (GCSE, A Level) | Calm, serious and quiet, for a teenager revising | No | Almost nothing; very soft gradient waves |

Add for KS1 and KS2 only, if you want the card frame drawn in rather than left to CSS:

> A large white rounded rectangle fills the middle of the frame, with a soft coloured outline —
> an empty card for text to sit in.

## What changes with the subject

| Subject | Palette | Props |
|---|---|---|
| **Maths** | Sky blue and white | Counting blocks, a ruler, a set square, an abacus, a calculator, a pair of compasses |
| **English** | Lilac and soft purple | A stack of books, pencils in a pot, an open notebook |
| **Science** | Fresh green and teal | A round flask, a leaf, a magnifying glass |
| **Biology** | Green | A leaf, a microscope, a DNA helix, a petri dish |
| **Chemistry** | Teal and amber | A conical flask, a test-tube rack, a bunsen burner |
| **Physics** | Indigo and cyan | A magnet, a prism with a light ray, a circuit symbol, a pendulum |
| **General** | Warm blue and violet | A stack of books, a pencil, a paper plane |

## A worked example

KS1 · Maths:

> ABSOLUTELY NO TEXT OF ANY KIND IN THE IMAGE. No words, no letters, no numbers, no captions, no
> labels, no signs, no writing on any object, no watermark, no logo. The image must be purely
> pictorial. A soft, friendly background illustration for a children's learning app. Smooth
> rounded shapes, gentle depth and soft shadows, clean and uncluttered, high-key colour. Bright
> and playful, for a five to seven year old. A friendly cartoon child in the lower left corner,
> smiling, drawn in a soft 3-D style. Fluffy clouds and a sun at the top, rolling hills along the
> bottom. A sky-blue and white palette. Props: coloured counting blocks, a ruler, a set square,
> an abacus. The centre of the image must stay almost empty and very pale so dark text can be
> read over it. Put every element around the edges: the lower left and lower right corners, and
> the top. Nothing busy in the middle. A wide landscape illustration, 16:9, with the middle third
> kept simple and uncluttered.

## Which files the app looks for

`sceneImage()` resolves **the exact subject, then its family, then general**, and stops at the
first file that exists — so a KS1 biology deck lands on KS1's science picture rather than asking
for a file nobody drew.

| Stage | Files that must exist |
|---|---|
| `ks1`, `ks2` | `maths`, `english`, `science`, `general` |
| `ks3`, `gcse` | `maths`, `english`, `science`, `biology`, `chemistry`, `physics`, `general` |

`client/src/features/flashcards/sceneImage.ts` holds that list, and a test walks the real folder
and fails if the two ever disagree.

## Adding or replacing one

1. Draw it 16:9, as large as the tool will give you.
2. Put it in `client/public/images/scenes` as `<stage>-<subject>.jpg`.
3. **Compress it.** The originals arrive around 1.5 MB each; 1800px wide at JPEG quality 80 is
   about 95 KB and indistinguishable behind a card. A megabyte per background is the mistake
   tracked in #119.
4. If it is a new subject, add it to `SCENES` in `sceneImage.ts` and to `SUBJECTS` if the name
   needs matching.

There is also a generator for a first cut, which writes straight into the engine's media volume:

```bash
docker compose exec engine python -m app.tools.flashcards.scenes --dry-run
docker compose exec engine python -m app.tools.flashcards.scenes --only ks1-maths
```

It is a starting point, not the source of truth: the committed art is whatever the team drew.
