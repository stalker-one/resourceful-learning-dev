# Smart Flashcards

*Flashcards nobody has to build.* Feature key: `flashcards`. Phase 3 (Sprint 6).

## What is built (#129)

**Cards are generated from the curriculum, not typed.**

Admin-authored decks are still served alongside — the spec always said they stay available and
merge into the same UI, and a school that has published its own cards should not lose them. A deck
is `{ id, title, subject, unit, cards }` whatever made it.

A learner picks their place in the curriculum — key stage, year, subject, unit, topic — exactly as
they do for a worksheet or a test, and the engine writes the deck. The first cut of this tool
served only the decks an admin had entered by hand, and then grew a screen for typing your own,
which is a worse version of something the platform already does well and useless to a child whose
school has published nothing.

Three screens: the library, choosing what to make cards about, and one deck being studied.

### What the research said

| Tool | How a deck starts | Images |
|---|---|---|
| Quizlet "Smart Assist" | Type a topic, paste notes, or upload a PDF | None generated; added by hand afterwards |
| Knowt | PDFs, notes, video | No |
| Revisely | PDF to cards | No |
| Brainscape | Manual and imported | No; its idea worth stealing is confidence 1–5 driving repetition |

Two things follow. **Nobody generates against a national curriculum year group** — that is this
platform's edge, and it is the flow its other tools already use. And **nobody lets a model draw
the picture**, because models get quantities wrong; the cards therefore reuse the deterministic
visual contract built for the quiz (#911), where the generator gives the numbers and the browser
draws them.

### Which curriculum

**The Resource Hub mirror**, like every other new tool (`CLAUDE.md` rule 10, #937).

The first cut (#129) read the admin Content Manager's Mongo tree instead. That made Flashcards
list different years, subjects and topics from Worksheet Builder, Test Me and Revision Roulette,
with a picker of its own. It now uses the shared `CurriculumPicker` over `/api/curriculum/*`, so a
learner sees the same curriculum in every tool. Skill Quest keeps the Content Manager.

The engine is still sent **names**, not ids. The server looks them up in the mirror
(`curriculum.ts`): topic, unit and subject from `/curriculum/topics/:id`, key stage and year from
`/curriculum/keystages`.

### Making a deck

`MakeCardsPage` asks in **three steps**, the Worksheet Builder's shape (#971): **Topic ->
Cards -> Generate**, with the kit `Stepper` in the band, a heading and one line of hint per
step, and Back / Next step at the foot. It used to be one long scroll — the picker and three
choice groups stacked with a button under them — which asks for exactly as much as the builder
does and felt twice the size for want of anything saying where you were.

The step lives in `?step=`, so a reload and the browser's back button land where the learner
was. Leaving step 1 without a topic is refused with a reason rather than a button that does
nothing, and step 3 reads the choices back before anything is written. A rail carries the
choices on every step.

While the engine works, the screen names the stage — reading the curriculum, writing, checking
— because a cold topic takes several seconds and a button reading "Writing your cards..."
looks like a page that has stopped. The bar travels rather than fills: the server answers when
the deck is written and there is no percentage to report, and a bar claiming 60% would be a
lie told to a child.

Step 2 holds the three choices:

- **What kind** — a bit of everything, key terms, quick questions, or formulae and rules. The
  brief's packs, as something the generator can be told.
- **How many** — 8, 12 or 20. The brief asks for 6–12 at primary and 10–20 at secondary; one list
  covers both, because a Year 4 who wants twenty cards should be allowed twenty.
- **How hard** — foundation, mixed or higher.

It posts the **hub topic id** with the picker's `keyStage` and `yearGroup` codes. The server
looks every name up in the mirror rather than trusting the browser, because those names are what
the engine writes against and a renamed unit should change the cards rather than be remembered
wrong. It refuses a year the topic is not taught in (`400 TOPIC_NOT_IN_YEAR`) and an unknown topic
(`404`). It also checks the learner's plan against the subject the mirror gives, as Test Me does.
`labelsKey` records the names a deck was written under; when they change, the deck empties and
regenerates.

### Decks are shared

`GeneratedDeck` is keyed on topic **and** band **and** style **and** prompt version, and holds up
to 24 cards. A hub topic is stored as `hub:<topicId>:<yearGroup>`, because a hub topic can be
taught in more than one year and a deck keyed on the topic alone would reset its cards whenever
the other year asked. Decks made before #937 are filed under a Content Manager id and stay
studyable. Two learners on the same Year 5 photosynthesis topic get the same cards, the way two
learners on the same Skill Quest topic get questions from the same pool — generation is the
expensive part and the cards are no less good for being read twice. What is personal is the
progress, which is keyed on the card, so the shared deck and the private history never have to
know about each other.

A cold topic generates once, synchronously, because the learner is waiting. A deck that is merely
thin is served as it is and topped up behind them, with the fronts it already holds sent as
`avoid` so the top-up writes different cards.

### The library

- A **`ToolBanner`**, the same band every other tool opens with, with four reasons underneath.
- **Search and a subject filter**, both client-side over the decks already fetched.
- **Deck-shaped placeholders while it loads**, as many as fill a screen. The page used to be a
  heading and one small skeleton, which is about 200px of content: the footer rode up under the
  header and the tool looked broken before it had said anything.
- Generated decks the learner has actually opened, alongside their school's published ones.

### Studying

Flip, then judge yourself: **I knew it** / **Not yet**. A card is graded only once its answer has
been seen — marking yourself against a face-down card is how the schedule gets fooled and then
nothing sticks, so the buttons stay disabled until it turns over. Space flips, `1` misses, `2`
knows; somebody drilling thirty cards should never reach for a mouse.

The whole sitting is sent **once, at the end**. Twenty cards on a phone should not be twenty round
trips, and if the write fails the score still stands on screen — they did the work.

### When a card comes round again

`nextDue(streak)`: one day, then two, four, eight, capped at a fortnight. A missed card is due
**immediately**, which is what people expect of a flashcard. Deliberately not Leitner or SM-2:
those earn their complexity over months of daily use, and somebody revising for a test next week is
better served by "the ones you missed, again, now" than by an optimal interval they never reach.

Progress is **per card, per learner** — a deck-level score would say somebody is 70% through
Fractions and nothing about *which* three cards to put in front of them next.

### Key-stage bands

The page carries `data-band` from `client/src/core/keyStage/band.ts`, and the stylesheet branches
once on it:

| Band | Years | Treatment |
|---|---|---|
| `playful` | EYFS, KS1, KS2, KS3 | Colour, a real 3-D flip, generous type, "I knew it!" |
| `focused` | KS4 (GCSE), KS5 (A Level) | Squarer, quieter, denser, a 220 ms flip, "Knew it" |

Two bands rather than five: a per-year palette is five sets of tokens to keep in step and five
chances for one to drift, and the real break in what people need is between primary / lower
secondary and the exam years. Unknown years get `playful` — it is readable by everybody, where the
dense one is genuinely harder for a child.

At `prefers-reduced-motion` the flip becomes a cut and the celebration stops bouncing, in both
bands. Neither carries information the words do not.

### Looks by key stage (#968)

- **Deck list (every age):** the banner, then search with Year group / Subject / Topic filters.
  - **Continue revising** row: decks already under way, with % known.
  - **Explore** grid: subject chips and a sort (ready now, A to Z, most cards). Each deck leads with an art panel in its subject's colour (`ui/subjectTone`).
  - **The picture on the panel is the topic's, not the subject's (#973).** Every Maths deck led
    with the same calculator, so a page of twelve was twelve identical blue rectangles and the art
    told a learner nothing. `ui/topicMotif` matches the title and unit against about thirty ideas —
    fractions, shapes, time, money, graphs, cells, forces, maps, grammar — and falls back to the
    subject, then to a stack of cards. Never a letter.
  - **Five shades of the subject's colour**, chosen by a hash of the title. Five, not fifty: the
    point is that twelve Maths decks are not twelve identical rectangles, not that each deck owns a
    colour — they all still read as maths-blue. Stable, so a grid does not change colour when it
    re-sorts.
- **Study screen (every age):** the deck's subject icon tile, a **Shuffle** button (restarts the deck in a new order) and a faint subject watermark on the question.
- **KS1 and KS2 (Reception included),** from `isEarlyYears()` in `core/keyStage/band`, on top of the playful band:
  - Bigger, floating deck pictures and "Let's play" buttons.
  - A star pops for each card they knew, with a running star count.
  - At the end, confetti, a cheering mascot and the stars earned (`junior/Celebration.tsx`).
  - Sounds: a ding for known, a tap on flip, a low note for again, a fanfare at the end. They're generated with Web Audio (`junior/sounds.ts`), on by default, and the mute is remembered in `localStorage` (`flashcardsSoundOff`).
- **KS3, GCSE and A Level:** don't get these extras. All of the motion stops under `prefers-reduced-motion`.

### The world a deck is studied in (#972)

The study screen was a white card on a white page at every age. It is now a *place*, drawn behind
the card from `ui/LearningScene` — which is where it lives since Test Me and the Roulette started
drawing it too (#982); it began in this feature:

| Level | Who | What is drawn |
|---|---|---|
| `junior` | Reception to **Year 7** | Sky, a sun, drifting clouds, green hills, a signpost painted with the subject, and a mascot holding the subject's emblem |
| `lower` | Year 8 and Year 9 | The same sky and hills with the volume down, no characters — one large faded emblem instead |
| `calm` | GCSE, A Level | A tint on the floor and nothing else |

**Drawn, not fetched.** Inline SVG and CSS tokens, for the same reason the question pictures are:
commissioned art is one file per subject per key stage — thirty-odd images to make, ship, cache and
keep in step — where a drawing recolours itself from `ui/subjectTone` and costs nothing to
download.

**Grass is green everywhere, tinted by the subject.** Hills in the subject's own colour under a sky
in the same colour is one flat wash: a blue page for maths, a pink one for chemistry. The sky takes
the subject's hue and the ground stays grass, which is what the eye reads as *outside*.

The props come from `scene/kind.ts`, matched on what the subject's name contains — Biology,
Chemistry and Physics are tested before the catch-all `science`, or all three would be flasks.
Eleven emblems: number keys, a leaf, a flask, an atom, an open book, a speech bubble, a globe, an
hourglass, a laptop, a palette, and a stack of cards for anything unmatched.

The whole thing is `aria-hidden` and `pointer-events: none` — it carries nothing the words do not —
and every bit of motion stops at `prefers-reduced-motion`. On a phone the signpost and sun are
dropped: there is room for the place or the card, and the card wins.

**The header** carries what the mock-up draws: the subject, the deck, the key stage as its own
pill, and — for KS1 and KS2 only — the streak and XP. The site nav shows both on every page, so
repeating them is a duplicate; it is worth it for the band that is here to play and not worth it
for somebody revising, who can read the nav.

**The two buttons** are `Didn't know` and `Knew it`, one line each in the mock-up's shapes. They
were two-line buttons with a note under each title, which is a paragraph to read at the one moment
a learner has already decided. "Didn't know" is a plain pill with a red mark rather than a red
button: two saturated buttons side by side read as a choice between two alarms.

### The study screen, to the team's mock-ups (#986)

- **The subject's colour runs through the whole screen**, not just a badge: `data-tone` on the
  page root themes the card's border, the Question pill, the progress pips and the Knew it button
  together. That is the difference between a maths deck and a science deck feeling like different
  places and feeling like the same page relabelled.
- **A filled subject chip** — "Maths Flashcards" with the subject's mark in it — and an amber
  **key-stage badge with the years spelled out**: "KS1" over "Years 1 – 2". "KS1" alone means
  nothing to a six-year-old or to the parent beside them; the years are what let somebody check
  the deck is for the right child.
- **One pip per card**, filled as they go, with "Card 4 of 10" beside them. A bar says "about two
  thirds"; ten pips say "four of ten, six to go", which is the question a child actually has.
- **XP and streak** for the playful band only. An exam year has both in the site nav already.
- **Round arrows on the card's own edges**, overlapping it.

### Read Aloud (#986)

Web Speech (`speechSynthesis`), a British voice where there is one, read slowly, reading the
question — or the answer once the card is turned over.

**The button is not rendered where the browser has no voice.** `speechSynthesis` exists on devices
with none installed — some Android builds, most locked-down school machines — and there it
silently does nothing. A button that does nothing is worse than no button, so the hook reports
`supported: false` and the screen leaves it out.

It sits *under* the card rather than on it, because the card is itself a `<button>` and a button
inside a button is not something a browser or a screen reader can make sense of.

**Deliberately not behind the junior sound toggle**, which the issue first said it would be. That
mute is for the ding, the tap and the fanfare — decoration. This is a child pressing a button
because they cannot read the card, and taking it away from them for turning the jingles off would
be the wrong trade every time.

### The panel before there is a photograph (#999)

`ui/CoverArt` draws it: a two-stop wash with a direction, **the topic's own motif tiled across
it** at low opacity, and one large mark with a shadow under it. Five shades of the wash, from the
same stable per-title hash the panels already used.

The tile is the part that matters. Four panels used to be four coloured rectangles with a thin
glyph in the middle of each — the topic was in the title underneath and nowhere in the picture.
Fractions are now tiled with cut circles, shapes with triangles, cells with cells, at a size the
eye reads as texture before it reads as picture.

It is the **floor**, not the goal: once `titleImage` exists the photograph fills the panel and
none of this renders. But the floor is what every deck shows before a cover is generated, what
admin-authored decks show for good, and what a learner sees while a slow image loads.

### The deck's cover (#994)

A deck gets the same generated picture a worksheet on that topic gets — one key, one generation,
two tools. See "The cover a sheet is recognised by" in `worksheet-builder.md` for how the file
reaches the browser; the flashcards side is the second caller, not a second pipeline. A deck with
no cover keeps the drawn motif (#973), which is also what every deck made before this keeps, and
what admin-authored decks keep for good because they never go through the pipeline.

### Pictures on cards

The same contract the quiz uses (`app/core/schemas/visual.py`): the generator gives numbers, the
browser draws them, and no image model is ever asked for an exact quantity. Five kinds:

| `renderType` | For | Fields |
|---|---|---|
| `counting_objects` | "how many stars?" | `object`, `count`, `columns` |
| `compare_groups` | "which group has fewer?" | `groupLabels`, `groupCounts` |
| `array` | "3 lots of 4" | `rows`, `columns` |
| `place_value` | tens rods and ones cubes | `tens`, `ones` |
| `number_line` | counting on | `lineFrom`, `lineTo`, `lineStart`, `lineStep`, `lineOperator` |
| `fraction_bar` | "a quarter of 12" | `parts`, `shaded`, `of` |
| `fraction_shape` | a circle or bar in parts | `parts`, `shaded` |
| `shapes` | "which shape has a flat base and a pointed top?" | `shapes` (1–4), optional `shapeLabels` |
| `clock` | "what time is this?" | `hour`, `minute` |
| `angle` | "is this acute or obtuse?" | `degrees` |
| `bar_chart` | reading data off a chart | `groupLabels`, `groupCounts` |

**The ones about a number are checked against the answer; the rest are checked for sense.** A
count is a number we hold, so `check_counting` can re-derive the answer and refuse a card whose
back disagrees. "Which of these has a flat base and a pointed top" is answered by looking, so
`check_shapes` can only refuse an empty row, more than four to compare, or a row labelled half
way — the shape names are the model's to get right. `check_simple` dispatches to whichever fits,
so adding a kind is a row in that table and a renderer in the browser.

**Unlabelled is the useful default.** When the card asks the learner to name the shape, writing
its name underneath answers the card; the screen-reader description does the same thing, saying
"2 shapes to look at" rather than naming them.

## Seeding the pool (#1002)

Every deck used to be written the moment a learner asked for it: the first learner on a topic
waited several seconds and the platform paid for a generation, and a topic nobody had opened had
nothing at all. The seeder fills the pool ahead of time, so a topic is instant and free by the
time anybody meets it.

```bash
docker compose exec engine python -m app.tools.flashcards.seed --dry-run
docker compose exec engine python -m app.tools.flashcards.seed --key-stage KS1 --year "Year 1"
docker compose exec engine python -m app.tools.flashcards.seed            # the whole hub
docker compose exec engine python -m app.tools.flashcards.seed --resume <run-id>
```

`--subject`, `--limit`, `--count`, `--band`, `--style` and `--no-covers` narrow it further.
**Every topic costs model calls** — one for the cards, one for the cover the first time any piece
needs that picture — so `--dry-run` first on anything bigger than a year.

### Where the cards live, and why the server did not change

The engine has no Mongo; decks are the server's. Rather than invent a direction of call that does
not exist, the seeder fills a pool in **the engine's own Postgres**, exactly as Test Me's question
pool has worked since #698. `build_deck` serves from the pool first and only asks the model when
the pool is thin — so the server asks for a deck the way it always has, and a seeded topic simply
answers without a generation behind it.

The pool is all-or-nothing per request. Half a deck from the pool and half from the model would
cost a generation anyway and arrive slower than generating the lot, so a thin pool is not used;
filling pools that are not thin is the seeder's job.

### The schema

| Table | What it holds |
|---|---|
| `flashcard_cards` | The pool. One row per card, keyed by topic **and year group** as well as band, style and prompt version — a hub topic can be taught in more than one year, and a Year 3 deck and a Year 6 deck on the same topic are not the same cards. |
| `flashcard_seed_runs` | One row per run: the filters it was given, totals, and when it finished. |
| `flashcard_seed_topics` | One row per topic in a run: pending / done / failed, attempts, the error, cards written, cover key. |

A topic's row is written **before** the model is called, not after, so a run killed mid-topic
resumes knowing that topic was started and not finished rather than silently skipping it. One
failing topic is recorded and the run carries on; a run of three thousand topics cannot be ended
by one of them.

The walk is driven from `rh_availability` rather than from topics directly: a unit exists once but
is *offered* to particular (key stage, year) pairs, and a deck belongs to the year it is taught in.
Walking topics alone would seed a Year 3 deck for a topic only Year 6 is taught.

The engine is still sent **names** and not ids for generation (#937) — it writes against the
words, and a renamed unit should change the cards. `topicId` is optional on the request and is
only how a pool is *filed*, because names are not stable enough to file a thousand topics under.

## The deck list's filters (#1013)

The Year group, Subject and Topic filters list **the curriculum from the Resource Hub mirror**
(`/api/curriculum/*`), as My Worksheets does: every year, the subjects taught in the chosen year
and the units of the chosen subject. They used to list only what the learner's own decks happened
to cover, so a learner with three decks saw three years. A deck matches on its labels (year,
subject and unit names, without case). A choice with no deck yet says so and offers **Make new
cards**. If the mirror cannot be reached, the filters fall back to the decks' own labels.

The banner is `/images/tools/flashcard-banner-ltst.png` with `clearCopy` (no panel behind the
words), on both the list and Make my cards.

## Picture-tile answers (#1022)

A card for the youngest learners can be answered by **pointing at a picture** rather than by
turning it over. For a child still learning to read, the picture is the question.

```
Which word rhymes with cat?

   🧢        🦇        🐶
  cap       bat       dog
```

### What a tile's picture actually is

Two things, and never a third:

- an **emoji**, which is the only way to show a cap or a bat — the drawing renderer knows eight
  objects and a closed list of shapes, and none of them is a cap;
- a **drawn `visual`**, the same numeric spec the card front uses, for the things the renderer
  really can draw exactly: three counters, a cone, half a bar.

**No generated artwork.** Three pictures a card across a twelve-card deck is a generation bill for
something an emoji does well, and it would be paid again for every deck.

### Who gets them

Only KS1 and below — `prompts.early_years`. A GCSE learner revising does not want three buttons
with emoji on them, so the tile rules are never added to their prompt and their cards are exactly
the cards they were before.

### It is still self-marked

Picking a tile is this card's version of turning it over: the answer shows, the grade is taken
from what they chose, and **the right tile is marked even when they missed it** — a child shown
only that they were wrong has learned nothing. A six-year-old pressing "Knew it" honestly is a
lot to ask, which is the whole reason the grade is read from the tile instead.

### How it fails

All-or-nothing, in both services. A set with two right answers, or none, or one tile, or a blank
label **loses its tiles and keeps its card**: what is left is an ordinary flashcard, which is a
worse card but not a broken one. The engine drops them in `service.validate` and the server drops
them again in `stored()`, because the engine is not the only thing that can put a card in a deck.

A card without tiles — every card in every deck written before this — behaves exactly as it
always has.

## Endpoints

| Route | What |
|---|---|
| `POST /api/flashcards/decks/generate` | `{ topicId, keyStage, yearGroup?, count, difficulty, style }` (hub topic id and picker codes) → the deck, generating or topping it up |
| `GET /api/flashcards/decks?subject=&unit=` | Published decks **and** the generated ones this learner has opened, with their counts |
| `GET /api/flashcards/decks/:id` | The deck's cards, **due first, then by lowest streak**. Generated or published — an id is only ever one of the two |
| `POST /api/flashcards/decks/:id/review` | `{ results: [{ cardId, known }], minutes }` — one sitting |
| `GET /api/flashcards/progress` | `{ seen, known, due }` for the hub card |

All of them sit behind `studentAuth` **and** `engineUserFor`, which resolves the *effective* plan — an
admin, a complimentary tester and a child on a parent's family plan all reach a plan they never
bought, and without that second step `requireFeature` refuses them 402 for a tool they are entitled
to.

A review only writes progress for cards that are actually in that deck; a crafted body cannot
reach into another deck's cards.

XP is **1 a card**, deliberately small against a marked quiz: a flashcard is self-marked, and
making it competitive would make lying to yourself the fastest way up the leaderboard.

## What the engine refuses to write

A card is never marked, so a wrong one is not caught the way a wrong quiz answer is — it is simply
learned. `engine/app/tools/flashcards` drops a card that:

- **answers itself** — the back quoted inside the front, or a front made of more than 70% of the
  back's own content words, which is the same failure wearing a question mark
- **repeats** one already in the deck, or another in the same batch
- reads **above the key stage**, or trips the safety validator
- **promises a picture it has not got** — the shared `demands_visual` test, and then the count
  checked against the back, exactly as the quiz does it

If nothing survives, the call fails with `FLASHCARDS_EMPTY_BATCH` rather than answering with an
empty deck.

## Still to come

- `#114` — engine generation from hub slides, cached per topic in `flashcards_decks`
- **Quick test** — cards turned into 5–10 questions through the shared question contract
- Topic-keyed decks (`?topicId=`), once generated decks exist to key
- A test for a year group the school has uploaded no subjects for: the picker handles it, but
  driving the empty case through the dropdowns proved flaky and a hollow test is worse than none
- **CSV / JSON import** and sharing a deck between accounts (both in the brief, neither built)
- Generating from a learner's own notes or an uploaded PDF, the way Quizlet and Knowt do
- Bookmarks and a "practise difficult cards" pass, which the brief draws as its own button

## Acceptance (from #69)

Deck for any topic with slides in < 10 s cold / instant warm; ≥ 15 validated cards per topic;
keyboard flip/grade; progress persisted; Quick test records attempts in the learning profile.
Keyboard and persistence are done; the rest wait on #114.
