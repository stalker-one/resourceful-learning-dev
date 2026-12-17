# Worksheet Builder

*Create a polished, curriculum-aware worksheet in under a minute.* Feature key: `worksheet-builder`. Phase 1.

## User flow (one page, #1114)

The form was three steps — topic, options, review — with a stepper and a Next between each. Every answer fits on one screen beside the rail, so the steps were three clicks of ceremony around four questions. It is one page with one action now.

1. **Curriculum** — the shared `ui/TopicPicker` (#1106): three panels across — **key stage & year**, **subject**, then **unit & topic**. The same picker Flashcards and Test Me in 5 use, so a teacher learns it once. **The topic is optional** (#1109): choose a unit and the sheet covers all of it; choose a topic and it covers only that. A "Your selection" card in the rail keeps the running choice in view. **KS3 has no year to choose** (#1196): pick KS3 and the subject, and Unit lists every KS3 unit of all three years, under Year 7, Year 8 and Year 9 headings, because each year has its own "UNIT 1". The unit picked sets the year, so the worksheet is stored and generated exactly as before. The same applies in Test Me in 5; other key stages still ask for the year.
2. **Options** — Length (`10 | 20 | 30 min | custom` → estimated questions), Difficulty (`foundation | mixed | higher`) and Question style (`smart | practice | exam`) across in a row of compact boxes, each wearing the chosen option's own colour. **Extras** fold away behind a summary saying what is on: Include (`worked_example`, `answer_sheet`, `challenge_question`, `hints`), Style (`printer_friendly | colourful`), and free text "Anything specific?" (≤ 200 chars, treated as data). The estimate — "About 12 questions · 20 minutes" — sits under them.
3. **Generate** — one button, with "RL Checked" reassurance in the rail. It checks the curriculum first and then the options, and the refusal lands on whichever half is unanswered. Then live progress → **Preview** (worksheet + answers side by side) → Download PDF / Download with answers / Save to *My Worksheets*.

A "Use again" link saved before this still carries `?step=`; on one page it has nothing to select and is ignored.

### Generation stages (#190)

The screen names five steps; the engine emits four phases plus completion. `client/src/features/worksheet-builder/stages.ts` maps one to the other, and the engine's stage always decides — the percentage is only a fallback for a stage the client has not met, so adding a stage to the pipeline cannot strand the rail on step one.

| Engine event (`core/pipeline/runner.py`) | % | Step on screen |
|---|---|---|
| `context` | 0–10 | Understanding curriculum |
| `draft` | 10–45 | Creating questions |
| `validate`, `repair:<n>` | 65–80 | Checking answers |
| `cached` | 100 | Designing worksheet |
| `done` | 100 | Final quality check |

Every repair pass stays on *Checking answers*: it is the checking cycle, and a sheet that needed no repair would otherwise appear to skip a step. *Designing worksheet* has no event of its own — the engine composes the document inside the run — so it is ticked when `done` arrives rather than being left looking skipped.

Post-completion hooks (Sprint 6): *Mark My Worksheet* → add mistakes to Mistake Bank → recommend Skill Quest topic.

### Step 2 options (#225)

The design's four groups sit on top of the fields the engine already takes:

| Control | Options | Wire |
|---|---|---|
| Length | Quick · Standard · Extended | `lengthMinutes` 10 / 20 / 30 |
| Difficulty | Foundation · Standard · Challenge | `difficulty` foundation / mixed / higher |
| Question style | Smart mix · Practice · Exam-style | `questionMix` rl_recommended / short / exam_style |
| Mix question types | on / off | promotes `questionMix` to `mixed` (Smart mix already blends, so it stays `rl_recommended`) |
| Worked example | on / off | `include.workedExample` |
| Self assessment | on / off | `include.selfAssessment`, which the server folds into the resolved template as `show.selfCheck` |
| Fun elements | on / off | `style` colourful / printer_friendly |

`purpose` is no longer asked for on this step — the design does not show it — and stays at its
default of `practice`.

## Roles

Students (own), parents (for a child), teachers (for a class; can assign), school admins, platform admins. Generating requires a paid package (`402 PLAN_REQUIRED` with “Please subscribe to a package to generate the worksheet.” for free accounts — #887). Paid plans have a monthly allowance per account (#966): One Subject, Family, Full Access, Teacher and School (each teacher) get 50; the team's Insider plan is unlimited; a trial gets the allowance of the plan it trials; a paid plan not in the table gets 50, never the free 0. Override with `WORKSHEET_QUOTAS`. Feature flag `worksheet-builder` defaults **on** with those roles; creating uses `POST /api/worksheets` via the Vite `/api` proxy in local dev (browser shows `:5173`, Express answers on `:5002`).

## Contracts

`POST /api/worksheets` (server) → `POST /tools/worksheet-builder/generate` (engine)

```json
{
  "curriculum": { "keyStage": "KS4", "yearGroup": "Year 10", "subjectId": 12, "unitId": 88, "topicId": 431, "skill": "Quadratic equations", "examBoard": "AQA" },
  "purpose": "practice", "lengthMinutes": 20, "difficulty": "mixed", "questionMix": "rl_recommended",
  "include": { "workedExample": true, "answerSheet": true, "challenge": true, "hints": false },
  "style": "colourful", "notes": "focus on factorising, include real-life context",
  "weakAreas": false
}
```

Output (`WorksheetDocument`):

```json
{
  "id": "…", "title": "Quadratic Equations", "subtitle": "GCSE Mathematics · Year 10 · AQA",
  "meta": { "topic": "Quadratic equations", "skill": "Quadratic Equations", "timeMinutes": 20, "totalMarks": 18, "questionCount": 12 },
  "objectives": ["Solve quadratic equations using factorising…", "…"],
  "workedExample": { "problem": "…", "steps": ["…"], "answer": "…" },
  "sections": [
    { "id": "A", "title": "Solve", "instruction": "Solve the following…", "marksEach": "1–2",
      "questions": [ { "id": "q1", "type": "short", "stem": "Solve x^2 - 5x - 6 = 0", "latex": true, "answer": "x = 6 or x = -1", "expression": "x^2-5x-6=0", "marks": 1, "difficulty": "foundation", "solution": ["…"], "topicRef": 431 } ] },
    { "id": "B", "title": "Problem solving", "questions": [] },
    { "id": "C", "title": "Challenge", "questions": [] }
  ],
  "footer": { "challengeYourself": "Can you solve it without a calculator?" },
  "provenance": { "promptVersion": "worksheet-builder.generate@1", "model": "gemini-2.5-flash", "cacheKey": "…", "cached": false,
                  "validation": { "rounds": 1, "checks": ["schema","plan","alignment","maths","mcq","duplicates","distribution","marks","reading_age","safety","critic"], "advisory": [] } }
}
```

## Engine module (`engine/app/tools/worksheet_builder/`) — shipped in #52

Mounted at `/tools/worksheet-builder` when `FEATURES_ENABLED` lists `worksheet-builder`; runs on the
shared generation pipeline (`docs/engine/README.md` → *Generation pipeline*) and the job runner.

| File | Role |
|------|------|
| `schemas.py` | `WorksheetInput` (the request above), `WorksheetDraft` (what the model returns: title, objectives, worked example, sections A/B/C, footer) and `WorksheetDocument` (draft + `id`, `meta`, `provenance`). Questions use the shared `app/core/schemas/question.py` contract (`type`, `stem`, `latex`, `options`/`correctIndex`, `answer`, `expression`, `marks`, `difficulty`, `solution`, `hint`, `topicRef`). |
| `context.py` | Topic, unit, subject and objectives from the mirror (`rh_*`); difficulty descriptors per key stage; exam-board style notes (AQA / Edexcel / OCR / WJEC); weak-area topics from the signed `x-user-context` when `weakAreas=true`. Slide chunks attach with RAG (#43) — empty until then. |
| `concept.py` | **The concept pass (#385)**, run before the content call. `propose()` asks for three activity concepts from the form inputs we already collect — title, premise (what the pupil does), minutes, item count, figure kinds, whether it wants one illustration. `usable()` rejects a concept we cannot print: fewer than 3 items, more than the key stage's pages hold, or a figure kind `figures.py` cannot draw. `choose()` takes the usable one nearest the requested length, ties going to the order returned so the same three always pick the same one. All three land in `provenance`; a failure here returns `None` and the sheet falls back to the key stage's own headings. |
| `plan.py` | The sections of the sheet. A school's arrangement wins (#263); else the chosen activity is **one section** titled after it and briefed with its premise, plus a Challenge when the key stage has one and the sheet is long enough (#385); else the key stage's own headings as before. `question_count()` takes the activity's own item count when there is one and falls back to `lengthMinutes` × purpose × difficulty (20 min mixed KS3 practice = 12), both clamped to `item_budget()` — what three pages hold at that key stage. |
| `prompts.py` | `worksheet-builder.generate@6`: UK-teacher system prompt (expression required for numeric/algebraic answers, `latex` flag, four MCQ options, no personal data) and a user prompt built from the plan, the context and the chosen activity. `worksheet-builder.concepts@1` is the concept pass: three activities that differ in kind, each doable with a pencil on a printed sheet, asking only for figure kinds we can draw. `notes` is quoted as data, never as instructions. |
| `generator.py` | One structured call for the whole draft (`temperature 0.5`, tagged with the prompt version and topic), given the chosen activity when there is one. |
| `validator.py` | Deterministic checks then the critic: **plan** (section ids/counts, unique ids, worked example present, no extra sections), **alignment** (`topicRef` = requested topic), **maths policy** (see below), MCQ options, near-duplicate stems, difficulty spread, marks total, reading age, safety/PII. The LLM critic runs only when nothing is blocking. |
| `repair.py` | The model rewrites only the flagged questions; every unflagged question is restored verbatim afterwards, so a repair round can never quietly change a question that already passed. Whole-document findings (counts, marks) let any question move. Bounded by the pipeline (`RunOptions.max_repairs`, default 2) → `422 TOOL_OUTPUT_REJECTED` with the findings. |
| `service.py` | `WorksheetTool` (the pipeline `ToolDefinition`), whose `generate()` runs the concept pass first unless a school arranged the sheet; `finalize()` (meta totals, provenance: prompt version, model, cache key, cached flag, validation rounds/checks/advisory, the three concepts and which was chosen) and persistence in `worksheet_documents` (migration `0003`). |
| `router.py` | `POST /generate` → `202 {jobId, status}`; progress and the finished document on `GET /jobs/{id}/events` (`done` event → `result.document`); `?wait=true` returns the document inline. `GET /{id}` returns a saved document to its owner (or a platform admin); `422 WORKSHEET_INVALID_CURRICULUM` when the position is not in the mirror. |

### A sheet is one activity (#385)

Generation decides what the sheet *is* before it writes anything. The builder form does not
change — the same key stage, year group, subject, topic and length pickers — but between
*Generate* and the PDF there are now two model calls instead of one:

1. **Concept pass** (`concept.py`, `worksheet-builder.concepts@1`). Three activity concepts for
   the topic, differing in kind rather than wording: sort or match, find the mistake, a puzzle
   with a run of clues, measure and record, a scenario the items run through. Each carries a
   title, a premise addressed to the pupil, a duration, an item count, the figure kinds it needs
   and whether it wants one scene-setting picture.
2. **Content pass** (`generator.py`, `worksheet-builder.generate@6`). The chosen concept is
   written as a single coherent task: `activity.brief` at the top telling the pupil what they are
   doing, an optional `activity.stimulus` they work from, and the items as one numbered run.

The picking is ours, not the model's: a concept is usable only if we can draw what it asks for
and it fits the time and the pages, which are facts the engine holds and the model does not. The
two concepts not chosen are kept in `provenance` so a later issue can offer them as *try a
different idea* without the form growing a step. A cache hit skips the concept pass entirely, so
`provenance.concepts` is empty there and `cached` says why.

`rows` is flat and not `list[list[str]]` on purpose: a nested array was the only one in the draft schema and Gemini's structured output failed on it, losing two of thirteen sheets in a live run before a question was written. `test_the_draft_schema_has_no_nested_arrays` keeps it that way.

**The stimulus never holds the answers.** `kind` is `word_bank` (`words`), `text` (`body`),
`table` (`rows` — one string per row, cells separated by `|`, header row first) or `none`. A pupil who ignores it must still be able to
attempt every item, and a word bank may list more words than are needed. It is printed full
width above the questions, and a stimulus with nothing in it prints no box at all. The field is
`words` and not `items` because the renderer walks the stored document as plain dicts, where
`.items` is the dict's own method and would silently shadow it.

**A school's arrangement still wins.** A template with placed blocks (#263) is the sheet, so the
concept pass does not run and no call is paid for. Sheets generated before this carry no
`activity` and print exactly as they did.

**Verified maths only.** On a maths subject a question whose answer is a number, money, a unit
quantity or an assignment (`x = 3`) must carry an `expression` the verifier can evaluate
(`MATHS_NO_EXPRESSION` otherwise), and both a wrong answer and an unverifiable expression are
**blocking** — the repair round regenerates the question. The verifier evaluates arithmetic,
simplifies algebra, solves equations (every root must be declared) and accepts answers rounded to
the declared decimals (`4.24` for `2 + √5`). Ordering lists and prose answers are left to the
critic. Same-wording questions with different numbers ("the digit 8 in…", "the digit 3 in…") are
not duplicates.

**Tests** (`app/tools/worksheet_builder/tests/`): three golden drafts (KS3 place value, KS3 cells,
GCSE quadratics) under `fixtures/llm` pass every check; fifteen crafted bad drafts are each caught
by the expected code; repair merge, cache-key stability, prompt data-quoting; concept usability
and picking, the one-run activity plan, a teacher's arrangement surviving a concept, the brief and
stimulus rendering (and an empty one printing no box); job + inline + fetch routes on the migrated
database with the fake hub. `-m live` runs the production prompt against Gemini for a real-hub
topic and prints the draft as a fixture (needs `GEMINI_API_KEY`).

## Rendering (`render.py`, `templates/worksheet.html`, shared `app/core/render/`) — shipped in #53

The stored document prints as the sheet the client drew (`docs/design/2026-09-24-client/`):
a brand bar, a header line with name and date and a pill saying where the sheet sits in the
curriculum, a two-tone title with its subtitle and learning objective, then the sections as
full-width panels down one column (#374), and the footer the age expects. The answer sheet is the same page with
the answers and solution steps under each question, the correct multiple-choice option marked,
no writing space and "Teacher copy" where the name would go. A4 with page numbers via
WeasyPrint; both variants render in well under a second each.

**The page is laid out for the age it is for (#192).** The same topic prints as a different
document at each key stage, from the client's matrix
(`docs/design/2026-09-24-client/key-stage-matrix.jpg`):

| | EYFS | KS1 | KS2 | KS3 | GCSE | A Level |
|---|---|---|---|---|---|---|
| Feel | Playful | Playful | Engaging | Modern | Exam-focused | Academic |
| Body type | 20pt | 18pt | 14.5pt | 12pt | 11pt | 10.5pt |
| Questions/page | 3–5 | 4–7 | 6–10 | 8–12 | 8–15 | 5–10 |
| Visuals | heavy | heavy | moderate | selective | functional | minimal |
| Writing space | box 22mm | box 20mm | box 15mm | ruled 11mm | by marks | by marks |
| Instructions | ≤ 6 words | ≤ 8 words | ≤ 14 words | ≤ 20 words | command words | academic |
| Challenge | Have a go | Star challenge | Star challenge | Stretch | Exam challenge | Extension |
| Marks printed | no | no | yes | yes | yes | yes |

The tokens are read in three places: `plan.py` (how many questions the time buys at this age, and
which sections the sheet is made of), `prompts.py` (instruction length and tone, so a KS1 stem is
not a GCSE stem in large type) and the renderer (`--ks-*` custom properties plus `data-key-stage`
rules for the primary question panels, the answer box and figure size).

**The five templates (#193-#197)** are one template driven by those tokens, not five files —
`templates/worksheet.html` with the shared print rules in `app/core/render/templates/print.css`:

| | KS1 / EYFS | KS2 | KS3 | GCSE | A Level |
|---|---|---|---|---|---|
| Sections | Let's practise, Picture problems, Word problems | Quick Start, Practise, Use It, Problem Solving | Recall, Apply, Interpret, Think | Retrieval, Core Practice, Exam Practice | Retrieval, Application, Synoptic |
| Badge | number in a circle | number in a circle | lettered A-D | lettered A-D | lettered A-D |
| Columns | 2 | 2 | 2 | 2 | 1 |
| Header | name, date, year/stage/subject | + learning objective | + meta strip | + class, tier, board, key skills | + meta strip |
| Writing space | box beside a one-mark question, a full box for a worded one | box | ruled | ruled, sized by marks | ruled, sized by marks |
| Footer | Well done + stars + self check | self check | self check | self check + next steps | next steps |

A section runs into the next column rather than jumping to the next page (`column-fill: auto`,
`box-decoration-break: clone`), so a sheet fills its pages; a question itself never splits and a
section heading never ends a column on its own. Numbering follows the age: parts a) b) c) inside
a panel at primary, one run of numbers across the whole sheet from KS3 with `[2]` per question.

Sample documents for each key stage live in `tests/fixtures/samples/*.json` — a real sheet of
that age, used by the render tests and handy for checking a template change:
`docker exec rl_engine python -c "..."` then `pdftoppm -r 68 -png <file>.pdf page`.

| Piece | What it does |
|-------|--------------|
| `app/core/render/maths.py` | Maths for print: LaTeX → MathML → SVG with **ziamath** (pure Python; STIX glyph paths embedded in the SVG, so PDFs need no maths fonts and no JavaScript runtime — the "pre-rendered MathML" option in the issue, not KaTeX-in-JS). `$…$` / `\(…\)` are typeset verbatim; a `latex` question whose stem is plain text ("Solve x^2 - 7x + 12 = 0, giving your answers to 2 decimal places.") has its maths runs found heuristically and converted (`^2`, `*`, `sqrt()`, `<=`, `a/b`, units → `\mathrm`). Anything the typesetter rejects prints as escaped code. |
| `app/core/render/figures.py` | Optional `figure: {kind, params, caption}` on a question → inline SVG. Secondary: `rectangle`, `triangle` (right-angled), `line` (`y = mx + c`), `quadratic`, `bars`. Primary: `ten_frame`, `counters`, `array`, `number_line` (with jumps), `fraction_bar`, `fraction_circle`, `clock`, `shape`. Presentation attributes, not CSS (WeasyPrint ignores stylesheet `fill`/`stroke` on SVG), and every figure is capped so it cannot push a question onto the next page. |
| `app/core/render/icons.py` | Reward and self-check artwork drawn inline: `icon(name)` (star, trophy, three faces, tick, lightbulb), `self_check()` for the "how did you find this?" row, `stars(n)` for a KS1 reward panel. Inline because a worksheet is printed as often as it is read. |
| `app/core/render/key_stage.py` | **The key-stage design tokens (#192).** One frozen set per EYFS/KS1/KS2/KS3/KS4/KS5 holding type scale, questions per page, section and question gaps, visual density, answer-space rule, instruction length and tone, challenge label, whether marks and a mascot are printed, and panel tints — data, not five stylesheets, so the renderer, the prompt and the template builder (#200) read the same numbers. `tokens_for(key_stage, year_group)` resolves aliases (`Key Stage 2`, `GCSE`, `A Level`) and lets the year group win when it disagrees with the label. `css_variables()` / `css()` emit them as `--ks-*`. |
| `app/core/render/templates/` | `base.html` (brand bar, page footer, `data-theme`, `data-key-stage`, `data-feel`, and the tokens' `:root` block) and `print.css` (A4 `@page`, two themes: **printer_friendly** greyscale with thin rules, **colourful** brand gradient and tinted boxes; type, density and answer space read `--ks-*`; questions never split across pages, a section heading stays with its first question). |
| `app/core/render/pdf.py` | WeasyPrint imported lazily — HTML works everywhere, a PDF request on a host without Pango answers `503 RENDER_UNAVAILABLE`. `PdfCache` keeps rendered files under `MEDIA_DIR/render/…` keyed by a hash of template version + theme + variant + document, so a document renders once and downloads many times. |
| `render.py` | `render_html(document, answers, theme, hints)`, `render_pdf(cache, …)`, `theme_for()` (the request's `style` unless overridden), `filename()`. The layout comes from the document's own `meta.keyStage` / `meta.yearGroup`, so a stored worksheet re-renders for the age it was written for and two key stages never share a cached PDF. |
| Routes | `GET /tools/worksheet-builder/{id}/pdf?answers=0|1&theme=&hints=&download=` → `application/pdf` (`X-Cache: HIT|MISS`, attachment `<title-slug>[-answers].pdf`); `GET /{id}/html?answers=0|1` → the same page as HTML for previews. Owner-scoped like `GET /{id}`. |

Tests: `engine/tests/test_key_stage.py` asserts the token table against the client's matrix;
`test_render.py` renders the same worksheet at all six key stages against the golden file
`tests/fixtures/key_stage_pages.json` (type, density, marks, answer space, challenge label),
checks KS1 against GCSE directly, and renders each key stage's sample sheet — primary panels,
pictures and reward footer; lettered sections, marks and exam furniture above it — with the
`-m pdf` run proving every sample prints on A4 in three pages or fewer. Also `test_render.py` — calculator-syntax → LaTeX, run detection on real stems, figures, the HTML
of both variants and themes (answers only on the answer sheet, MCQ marking, hints, escaping), cache
key stability, the routes (503 where WeasyPrint is absent, 200 + cache HIT where present), and
`-m pdf` real A4 PDFs for the three golden documents (page size, text, < 3 s each). The `pdf`
tests run in CI and in the engine image; on Windows without Pango they skip. Rendered PNGs for a
visual check: `pdftoppm -r 60 -png <file>.pdf page` (poppler) on the container's output.

The server module below is #54.

## What is worth throwing a worksheet away for (#255)

A blocking finding bins the sheet. That is right for some problems and badly wrong for others, so
the critic's complaints are weighed before they are acted on:

| Finding | Blocks when |
|---|---|
| `CRITIC_INACCURATE` | **Always.** One wrong answer is one too many, whatever the sheet's length. |
| `CRITIC_OFF_TOPIC`, `CRITIC_UNCLEAR`, `CRITIC_UNSUITABLE`, `CRITIC_OTHER` | More than **20%** of the questions are affected. Below that they are advisory: the sheet ships and the finding is recorded. |

A share rather than a count, so it scales with the sheet: 2 of 12 ships, 3 of 12 does not, 1 of 3
does not. A complaint about the worksheet as a whole (no `item_ref`) is not a minority of it by
definition and keeps the severity the critic gave it.

The case this came from: a KS1 "finding fractions of shapes" sheet where one question in twelve
asked for a fraction of a *set of counters*. Adjacent enough that the model kept doing it and two
repair rounds could not shake it, so the teacher got an error instead of eleven good questions.
## The validators can see the pictures (#253)

A picture question's meaning is in the picture, so `items_of()` carries the figure into
`Item.extra` and two validators use it:

- **`near_duplicates`** treats the figure as part of what a question is *about*, alongside the
  numbers in its stem. Three "What fraction is shaded?" over three different shapes are three
  questions, not one repeated. Without this a KS1 fractions sheet was rejected every single time.
- **the critic** is shown the drawing in words (`picture: shape (name=circle, parts=4, shaded=1)`),
  because judging "What fraction is shaded?" on its wording alone is judging blind.

Both bit hardest at the key stages that lean most on pictures, which is the whole point of #243
and #245 — and would have got worse as the prompt insists on a figure wherever one is needed.

## Figures (#232, #243)

A question that counts shapes, reads a bar chart or measures an angle is wrong without its picture,
so the model returns the drawing spec **with** the question rather than as an afterthought. Fifteen
kinds, all drawn as SVG by `engine/app/core/render/figures.py` — nothing is fetched and nothing is
raster, so a figure costs no bytes and prints at any size:

`counters` · `ten_frame` · `array` · `number_line` · `fraction_bar` · `fraction_circle` · `clock` ·
`shape` · `symmetry` · `angle` · `rectangle` · `triangle` · `line` · `quadratic` · `bars`

`shape` takes `parts` and `shaded` as well as `name`, which is how "shade three quarters of this
shape" is asked before a child meets the notation. `symmetry` draws the mirror lines or leaves them
for the learner (`show: false` — usually the point of the question). `angle` prints the size only
when `showDegrees` is set, because a sheet that labels the angle it wants measured has given the
answer away.

A test asserts every kind in the schema has a drawer **and** is named in the prompt: a kind the
model may return but nothing can draw prints as an empty gap on a real sheet.

### Where a figure sits

`place_for(figure, question, columns=)` returns one of three, stamped on the element as
`data-place` for `print.css`:

| Placement | When |
|---|---|
| `across` | The figure *is* what is being read — a chart, a graph, a number line. It gets the full width and the question is a prompt under it. |
| `above` | The stem runs past ~90 characters (a word problem), or the question has options. The picture sets the scene and the question reads beneath it. |
| `beside` | Everything else: a small drawing next to a short question, the common case at primary. |

It is a rule of the figure's kind and the question's shape, not a template setting — a bar chart is
read whatever a school prefers. The one template input is the block's column count (#242): a
picture cannot sit beside text in a third of a page, so two or three columns always stack.

**No floats.** `beside` is a flex row on the question, because WeasyPrint 70 raises
`TypeError: unsupported operand type(s) for +: 'float' and 'str'` out of its own float layout when
the root box height is `auto` — that takes the whole sheet down rather than nudging one picture.

## Blocks (#222)

A sheet is a sequence of named panels, not a list of questions. The twelve the client's design
names live in `engine/app/core/render/blocks.py` and nowhere else:

| Block | Group | What it is |
|---|---|---|
| `title` | support | Name, date, subject, logo |
| `worked-example` | support | Step by step explanation |
| `tip` | support | Help, hints or key information |
| `short-questions` | questions | E.g. `4 + 5 = ?` |
| `picture-question` | questions | Images, counters or diagrams |
| `fill-in-the-blanks` | questions | Missing numbers or words |
| `multiple-choice` | questions | Choose the correct answer |
| `matching` | questions | Match items, pairs or labels |
| `word-problem` | questions | Story based questions |
| `challenge` | questions | Harder question to stretch |
| `well-done` | fun | End of worksheet message |
| `self-assessment` | fun | Emojis or rating |

`BLOCK_ORDER` is the order they come down the page; `classify()` names a block from the shape of
its questions (options win, then a figure, then a gap in the sentence, then a long stem); and
`span_for()` decides whether it takes half a row or the whole one — matching, a wide figure,
prose that runs on, and a worked example past primary all want the full measure.

The renderer stamps `data-block` and `data-span` on every panel, and `print.css` turns the span
into `grid-column` (#221). `GET /tools/worksheet-builder/blocks` serves the catalogue so the
template designer draws its palette from it rather than keeping a second list in step.

## Template builder (#200)

A school can override the key-stage tokens: its own logo, colours and name, bigger type for a
year that needs it, marks hidden, a different word for the challenge. Everything it does not
mention keeps the key stage's default, so a template is a small patch rather than a copy of the
whole design.

| Piece | What it does |
|-------|--------------|
| `engine/app/core/render/template.py` | `WorksheetTemplate`: the optional overrides and `apply(tokens)`, which returns the key-stage tokens with them on top. `css()` carries what a token set cannot — brand colours and the page margin — and `fingerprint()` keys the PDF cache, so two schools never share a rendered file. |
| `engine/app/tools/worksheet_builder/samples/` | One sample worksheet per key stage (EYFS previews against KS1). The preview and the render tests use the same documents. |
| `POST /tools/worksheet-builder/preview` | `{ keyStage, theme, answers, template }` → `{ html }`: the sample sheet rendered with the template being edited. Nothing is stored and nothing is generated — it is the same renderer the real sheet uses. |
| `server/src/core/worksheetTemplates/` | The record (Mongo, `worksheet_templates`) and `resolveTemplate`: most specific first — school + year + subject, then school + key stage, then the school's default, then the platform default. Nothing matching is not an error; the engine's tokens are the answer. |
| `server/src/modules/worksheet-templates/` | `/api/worksheet-templates` — list, create, read, patch, duplicate, reset, delete, `resolve`, and `preview`. A platform admin sees and edits everything including the platform default (`schoolId: null`); a school admin or teacher sees their school's templates plus the platform default and may only write their own. A learner gets 403. |
| `client/src/features/worksheet-templates/` | The admin page at `/admin/worksheet-templates`: the templates down the left, the editor in the middle, and a live preview of the sample sheet beside it. A **new** template starts with Title / Header, Multiple Choice, Short Questions and Well Done Panel rather than an empty arrangement (#264) — opening a saved one shows what was saved. A block may be placed more than once, so every row carries its own `id`, and a picture is pinned to that id. Export and import are plain JSON. |

**When a template applies.** The server resolves it as a worksheet is generated and sends it with
the request, so the engine stores it alongside the document: a printed sheet keeps the look it was
made with however the template changes afterwards, and the next worksheet picks up the new one.
Saving a template bumps its `version`, which is part of the render cache key.

## Layout and sections (#224, #263)

A template says what goes on the sheet and in what order. `overrides.blocks` is a list of
`{ id, kind, show?, span?, title?, … }`, and **the list is the sheet**: one panel per placed
block, in that order, and nothing else.

- `id` is this *placing*, not the kind. The same block may be placed more than once — a *Warm up*
  and a *Now try these* that are both Short Questions — each with its own heading, settings and
  picture. A template saved before this has no ids and the kind becomes the id.
- The **question blocks** (`short-questions`, `picture-question`, `word-problem`,
  `fill-in-the-blanks`, `multiple-choice`, `matching`, `challenge`) become the sections of the
  sheet. `challenge` is one of them (#264): it holds one or two questions harder than the rest,
  at the key stage's challenge mark weight, rather than the single line of encouragement it used
  to print — that line is still what an un-arranged sheet ends on.
- Everything else is **furniture** — `title`, `worked-example`, `tip`, `challenge`, `well-done`,
  `self-assessment` — switched on by being placed and off by being left out. `show: false` takes
  a placed block off without removing it from the arrangement. Placing one **overrules the key
  stage**: KS3 has no well done panel of its own, and a teacher who puts one on the layout gets
  one (#264). The key stage decides only where nobody has. They print in the order they were
  placed.
- **Every panel is headed with the block that made it**, so a teacher reading the sheet can see
  which row of the layout produced it. *Stretch*, *Next steps* and *How did you find this
  worksheet?* named none of their blocks; the key stage's own wording is kept as the line under
  the heading, and is still the heading itself on a sheet nobody arranged. `title` overrides both.
- `tip` prints a **Tip / Hint Box**: `footer.tip`, one or two lines of help for the whole sheet —
  the formula, rule or method these questions need. It used to print *Next steps*, a revision
  checklist, which is a list of what to do afterwards rather than a hint. That checklist is still
  the key stage's own closing panel on an un-arranged sheet and is not a block anyone can place.
- `self-assessment` is called **Feedback** in the palette: the challenge block is where a learner
  finds out what they can do, and this one asks how the sheet itself felt.
- `span` forces half a row or the whole one, overriding `span_for()`; `title` renames the heading.
- A template with **no** `blocks` at all — which is every worksheet generated without one — keeps
  the key stage's own plan, exactly as before.

**The plan is built from the same list.** `make_plan()` reads the arrangement, so the model is
asked for one section per placed block *shaped as that block*: four options and a `correctIndex`
for multiple choice, a `___` gap for fill in the blanks, a figure for a picture question. The
section records which block it was written for (`block`, `blockId`), the validator raises
`BLOCK_SHAPE` per question when the shape is wrong — blocking, so the repair round fixes it — and
`arrange()` matches each section back to its block by id.

This is why nothing is lost by the list being exhaustive: the sheet is generated from the
arrangement, so there are no questions outside it to drop. It replaces the earlier rule, where an
unnamed block still printed after the placed ones — which meant a teacher who placed one block
still got the whole key-stage sheet and the editor looked like a control that did nothing.

**The preview follows it too.** The sample worksheet is written in advance and cannot have a
section per block, so `sample_for()` deals the sample's sections out across the placed blocks,
under the teacher's headings. The questions are the sample's; the panels, the order, the widths,
the colours and the pictures are exactly what will print.

A picture uploaded against the template pins to one placed block by `blockId`, so a sheet with
three Short Questions panels puts it in the one it was given to rather than in all three. An
older `blockKind` pin still works and means the first block of that kind.

`GET /api/worksheet-templates/blocks` (staff only) proxies the engine's catalogue, so
`client/src/features/worksheet-templates/components/BlockEditor.tsx` draws its palette — grouped
All / Questions / Support / Fun — from the same twelve names the renderer uses, and the arrangement
beside it reorders, hides and removes them.

### What one block does (#242)

Clicking a placed block opens its settings. The school owns the **frame**, not the content:

| Setting | What it does |
|---|---|
| **Where the content comes from** | `dynamic` (the default) generates the block for whatever key stage, year, subject and topic the learner picked — that is the point of the tool. `static` prints `content` the school wrote once, word for word, and the generator leaves it alone. |
| `subjectId` / `topicId` | Narrow a dynamic block without pinning the rest of the sheet. |
| `columns` | 1, 2 or 3 across inside that block, overriding the sheet default. `column-count` in print.css, with `break-inside: avoid` so a question is never cut in half. |
| `images` | Three states. `false` keeps figures out of the block even where the question would carry one. `true` asks for one on **every** question in it — which is how a word problem comes with a picture of the situation it describes (#324); the Picture Question block already demands one, so `true` there changes nothing. Absent leaves it to the question, which is the default — anything else would strip figures from every template that already exists. |
| `colour` | One of `primary`, `accent`, `success`, `warning`, `muted`. Named, not free colour, so a sheet a school rearranged still reads as one family and still meets the contrast its key stage was built for. |

There is deliberately **no** way to edit the question text, the difficulty or the marks. Those are
the generator's and the curriculum's, and a school retyping them by hand is exactly how a sheet
stops matching the topic it claims to cover. `arrange()` carries these onto each entry and
`worksheet.html` stamps `data-columns` / `data-colour` on the panel.

## The teacher's own pictures (#245)

The engine draws the picture a *question* needs (#232, #243). Everything else that makes a KS1
sheet feel like a sheet — a mascot in the corner, a trophy at the end, something cheerful beside
the hard one — is the teacher's, uploaded against the template in the builder's Layout step.

| Piece | What it does |
|---|---|
| `POST /api/upload?folder=worksheet-templates` | The platform's one upload route, so a worksheet picture lands in the same `rl_uploads` volume, with the same size limit and the same backup, as everything else. |
| `overrides.images` | `{ url, alt?, role?, align?, blockKind? }`. Role is `decoration` (spread), `mascot` (header corner, once) or `counter`. |
| `engine/app/core/render/pictures.py` | `scatter()` decides where each one goes; `mascot_of()` pulls out the corner one. |
| `client/.../components/PictureLibrary.tsx` | Upload several at once, set what each is for, pin one to a block, remove. |

**Why the engine places them, not the teacher.** A template is designed against content that does
not exist yet — the questions are generated per topic, per learner — so there is no fixed page to
drag a picture onto. The teacher says what a picture is *for*; the sheet decides where it fits.

`scatter()` is **seeded from the worksheet**, not random: a teacher who checked one copy and then
printed thirty should get thirty of what they checked, and the cached PDF and a fresh render have
to agree. Within that it puts at most one picture in a block (so a sheet is never lopsided), skips
any block whose template turned pictures off (#242), honours a picture pinned to a named block, and
simply leaves the rest out rather than squeezing two into a panel or spilling onto a second page.

**Reaching the file.** One stored worksheet is read in two places, and they can reach different
addresses:

| Reader | Runs | Can reach `http://server:5002` |
|---|---|---|
| a browser showing the sheet | the user's machine | **no** — it is a compose-internal name |
| WeasyPrint making the PDF | the engine container | **yes** |

So the URL stays **relative** (`/api/uploads/…`), which is what the browser needs, and WeasyPrint —
which has no page to resolve it against — is handed **`ASSET_BASE_URL`** as its `base_url` instead.
That setting belongs to the **engine**, because the engine is what fetches.

Baking the absolute address into the document instead printed the picture into the PDF and left the
alt text showing on screen (#258). A picture the engine still cannot fetch is skipped by WeasyPrint
and the sheet prints anyway: a missing picture, not a broken worksheet.

## The template pages (#240, #241)

The designer used to be one page doing three jobs — a 14rem list, the whole editor and a live
preview, side by side inside the admin console's 72rem reading column. It read as a narrow strip on
any real screen and there was nowhere to put the settings above. It is now two pages:

| Route | What it is |
|---|---|
| `/admin/worksheet-templates` | The list, the width of the shell, laid out like My Worksheets: one row per template with what it covers, a Default badge, and **Edit · Preview · Duplicate · Delete**. Filters by key stage and name. The platform default cannot be deleted from here — it is the floor every other template stands on. |
| `/admin/worksheet-templates/new`, `/:id` | The builder. Five steps — Basic details, Layout & sections, Style & branding, Rules & behaviour, Review & publish — with a live preview beside them the whole way. |

The builder is `AdminPage width="fill"`: exactly as tall as what is left of the window, with each
pane scrolling itself, so the page never grows a scrollbar of its own. Step 2 is the three panes the
design shows — blocks, layout, preview — and a block's settings take the palette's place rather than
adding a fourth column, so the preview stays in view while you change the block you are looking at.

Every step is reachable from the rail at any time (`Stepper reachable="all"`) and Save sits in the
header throughout: a template you are editing is already valid, and you may have opened it to change
one colour. `useTemplateDraft` holds the draft, the curriculum cascade and the preview for all five,
because changing the key stage on step 1 has to move the preview on step 2.

## Preview (#223)

The preview is the printed page itself, not a second rendering of it. `GET /api/worksheets/:id/html`
proxies the engine's `/html` for the document — same stylesheet, same key-stage tokens, same school
template as the PDF — and the client shows it in `ui/PagePreview`, which renders the sheet at its
real A4 size (794 x 1123 at 96dpi) and scales it to whatever room the panel has, measured with a
`ResizeObserver`. The frame grows to its document's height, so a worksheet running to several pages
scrolls rather than being clipped, and a full-screen control opens it at reading size.

`PagePreview` lives in the design system because both the builder's result page and the template
designer use it; features never import across feature folders.

## Server module (`server/src/modules/worksheets/`)

- `POST /api/worksheets` (validate, quota, create record `status: queued`, call engine, return `{ id }`)
- `GET /api/worksheets/:id/events` (SSE relay), `GET /api/worksheets/:id`, `GET /api/worksheets` (My Worksheets, filters), `PATCH /api/worksheets/:id` (rename), `DELETE /api/worksheets/:id`
- `GET /api/worksheets/:id/pdf?answers=true|false` (streams the rendered file; cached)
- `POST /api/worksheets/:id/assign` (teacher/parent → students). Learners read their set work with `GET /api/worksheets?scope=assigned` — the student Revision Planner on `/profile` shows those sheets as **Homework**.
- Records `learningProfile.recordActivity` on completion.

**Who sees which assignment rows.** A worksheet set for a class carries one `assignments` row per
child, each with that child's due date and the teacher's own message to them. The owner and a
`platform_admin` get the whole list; every other reader — which is only ever a learner the sheet
was set for — gets their own row and nothing else (`assignmentView` in `policies.ts`,
`serializeWorksheet(doc, { forStudentId })`, #634). That applies to the list, the detail route and
the terminal SSE events alike, so anything reading `assignments[0]` as a learner is reading its
own assignment.

## Client (`client/src/features/worksheet-builder/`)

Pages: `CreateWorksheetPage` (`ToolBanner` with `/images/tools/new-worksheet-builder-banner.png`, `clearCopy` — #479; stepper + `?step=` deep link), `WorksheetPreviewPage`, `MyWorksheetsPage` (same banner + benefit strip). Components: `ContentStep` (shared `CurriculumPicker`), `OptionsStep`, `ReviewStep`, `GenerationProgress`, `WorksheetPreview` (KaTeX), `ReassuranceCard`. Draft lives in `useWorksheetDraft` (`sessionStorage`). MSW mocks in `mock/`. Enable the UI with `VITE_MOCK_API=true` (`/worksheets/new`).

### API layer (`api.ts`)

React Query hooks (`@tanstack/react-query`) wired to the server endpoints:

| Hook | Purpose |
|------|---------|
| `useWorksheetList(query)` | My Worksheets with pagination and filters (subject, year group, key stage, status, search) |
| `useRenameWorksheet()` | Rename a worksheet — `PATCH /api/worksheets/:id` (#191) |
| `useWorksheet(id)` | Single worksheet detail; auto-polls while `queued` or `running` |
| `useQuota()` | Current month's allowance (used/limit/remaining) |
| `useCreateWorksheet()` | Mutation to POST `/api/worksheets`; invalidates lists + quota |
| `useDeleteWorksheet()` | Mutation to DELETE `/api/worksheets/:id` |
| `useWorksheetGeneration()` | Full generation flow with SSE progress; calls `onReady`/`onFailed` |

Error states handled: validation (`400`), quota exceeded (upsell link to Pricing), engine unavailable (`503`), output rejected (retry with different options).

SSE utilities live in `core/api/sse.ts` (`useSse` hook, terminal events: `ready`, `failed`, `error`, `cancelled`).

### E2E smoke test (`e2e/worksheet-builder.spec.ts`)

Playwright test covering create → preview → download flow. Run with `npm run test:e2e`.

## The preview shows the printed file (#291)

The preview used to render the print HTML in an iframe at A4 **width** with its height set to the
document's own `scrollHeight` — one continuous strip. Browsers apply `@page`, page margins and the
break rules only when printing, so nothing paginated on screen and a sheet that previewed as one
page downloaded as two. The preview was never showing pages.

Both previews now show the PDF itself:

| Screen | Source |
|---|---|
| A saved worksheet | `GET /api/worksheets/:id/pdf?download=false` — the same route the Download button fetches |
| The template builder's sample | `POST /api/worksheet-templates/preview.pdf` → `POST /tools/worksheet-builder/preview.pdf` |

The builder has no document id to fetch a PDF for, so it posts the draft template and gets the
printed sample back; the client holds it as an object URL and revokes it when the draft changes.
That preview is cached by content (`PdfCache`) and never by age, because a draft changes on every
keystroke. `PagePreview` keeps its HTML mode for anything that has no printed form.

## The mascot (#291)

`show.mascotPosition` picks one of four corners: `top-left`, `top-right` (the default, where it has
always been), `bottom-left`, `bottom-right`. All four are places **in the flow** — the top two in
the header row, chosen with `order`, and the bottom two in a row of their own beneath the panels.
A mascot that is laid out cannot land on a question, which is what positioning it absolutely did
(#262). It is also larger: 28mm in the title slot, 24mm in the header, 26mm at the foot.
## Every block takes its own width (#290)

`span` and `columns` are set per block in the template builder. Until #290 the arrangement only
reached the **question** blocks: the panels at the foot — Tip / Hint Box, Well Done, Feedback —
were furniture with a fixed width, so setting one to "the whole row" changed the list and not the
sheet. `arrange()` now packs the question blocks and `render.py` builds the foot the same way,
both through `pack()` in `app/core/render/blocks.py`.

`pack(entries, columns=2)` closes the gap a lone half leaves behind: a half-width block with no
neighbour — because it is last, or because the block beside it took the whole row — widens to fill
the row it already occupies. The order never changes; a teacher placed these blocks in this order,
and widening one is not a reason to move it.

Since #374 `.sections` is a single column and every panel takes the whole measure, so the
packing only matters to `.sheet-foot`, which is still a two-column grid of short blocks.
### One column of full-width panels (#374)

`.sections` was a two-column grid with `align-items: stretch`, so two panels shared a row and the
shorter one stretched to the taller (#300). When such a row broke across a page, the shorter
panel's content all moved to the next page and **its own box stayed behind, empty** — measured at
988px on a KS1 two-column sheet, taller than the page it printed on. WeasyPrint sizes a grid row
from the full content height and then fragments the items out of it, so the box cannot be
reclaimed.

Measured alternatives on that sheet, before choosing:

| Change | Empty panels | Pages | Blank space |
|--------|--------------|-------|-------------|
| as it was (stretch, two columns) | 3 — 988px, 363px, 89px | 4 | 516px |
| `align-items: start` only | 2 — 988px, 89px | 4 | 516px |
| half-width panels never split | 1 — 988px | 5 | 1548px, incl. a 827px blank first page (#372 again) |
| **one column** | **0** | 4 | 551px |

So `.sections` is one column, `data-span` stays on the markup for the renderer and the template
builder but no longer picks a grid track, and the short closing blocks (well done, self
assessment, tip, next steps) carry `break-inside: avoid` — a fragment of a two-line block is all
border and no content, which is what the change left at KS2 as an 8px empty flex box.

It costs a page on that sheet, 3 → 4. Winning it back by flowing each panel's questions in two
columns **is not an option**: WeasyPrint balances columns across page breaks and the same render
went from 3.3s to 241s, 73x, for one sheet of paper. The page count comes back through the
measure-and-re-fit loop and the density steps (#388, #389).

## My Worksheets (#191)

`client/src/features/worksheet-builder/pages/MyWorksheetsPage.tsx`, to the client design
(`docs/design/2026-09-24-client/my-worksheets.jpg`). The list and create pages open with the shared
`ToolBanner` and `/images/tools/new-worksheet-builder-banner.png` (`clearCopy`, larger left-side
stacked title — #479). Four benefit tiles sit under the list banner. Create worksheet sits in the
list toolbar under the banner, not on the picture (#362).

- **Filters live in the URL** (`?subjectId=&yearGroup=&status=&q=`), so a reload — or a link sent
  to a colleague — lands on the same list. The server does the narrowing; `q` matches the title
  **or** the topic, because a teacher remembers one or the other.
- The subject and year filters are loaded from the Resource Hub mirror, so they offer the whole
  curriculum rather than only what happens to be on the current page of results.
- **Row actions**: Open and Download for a ready sheet, View progress while it runs, and an
  overflow menu with Rename, Duplicate and Delete. A failed row shows the engine's reason with
  **Edit** and **Try again**.
- **Duplicate, Edit and Try again all open the builder** on that sheet's own choices
  (`reuse.ts` → `builderLinkFor`). Nothing is copied on the server, so none of them spends a
  worksheet from the monthly allowance until Generate is pressed — which is what a teacher would
  expect of a button called Duplicate, and what makes Try again safe to press twice.
- **Thumbnails** are drawn from the worksheet itself by `WorksheetCover` — the key stage's colour
  band, a few ruled lines, and **the topic's mark** in the band (#973). Deliberately drawn rather
  than rendered: a page of twenty rows cannot render twenty real sheets, and a stored screenshot
  would be one more artefact to generate, keep and invalidate (#236).

  The mark used to be the title's first letter, which made "Vectors and Translations" a purple
  **V** and "Volume of prisms" the same purple **V** — a letter says nothing a title sitting beside
  it is not already saying. It now comes from the shared `ui/topicMotif`, matched on the title and
  the topic and falling back to the subject: vectors get an arrow, fractions a cut circle, cells an
  outlined cell. The same table the flashcard decks use, so a topic looks like itself wherever it
  appears. The list passes the subject name from the filter list the mirror already gave it.

## The cover a sheet is recognised by (#984)

Every generated worksheet gets **one illustration of its topic**, made by the image model while
the sheet is being written, and shown wherever the sheet appears in a list.

- **Generated once per topic, not per sheet.** The key is `sha256(model + style + subject)` and
  the subject is the topic — so two teachers who both ask for Year 4 fractions get one picture and
  one generation. That is the whole cost story.
- **A different style from the question figures.** A figure has to survive a nine-year-old school
  printer in black and white, so it asks for one plain object on white. A cover is looked at on a
  screen: colour, depth, filling the frame. Neither may contain words — a title baked into an
  image cannot be corrected, translated or read aloud, and the card already has the title beside
  it.
- **It does not refuse diagram words.** A *figure* for "Reading bar charts" would be dishonest,
  because the model cannot put the right bars on it. A *cover* for that topic is fine; nobody
  answers a question from a cover.

### How the file reaches the browser

The engine writes to `engine_media:/app/media/covers` and mounts nothing statically; the browser
is served from `uploads:/app/uploads`. Two volumes, so the file travels once:

1. The engine generates, caches by key, and returns `meta.coverKey` on the document.
2. The server's `finalize()` calls `storeCover()`, which fetches `GET /covers/<key>.png` from the
   engine with the service secret, checks the eight-byte PNG signature, and writes it to
   `uploads/covers/<key>.png`. Once per *new* cover; a topic another sheet already fetched is a
   `stat` and nothing more.
3. The worksheet row keeps `titleImage`, and the client renders it through `resolveAssetUrl()`.

**Nothing in this path may fail a worksheet.** Generation, fetch and store each return nothing on
failure and the client falls back to the drawn motif (#973), which is also what every sheet made
before this keeps.

## Where a picture comes from (#402)

A question that asks about a coin, a tooth or a circuit should show one. Nine open libraries are
asked, in the order they suit a school subject, and the best candidate wins:

| Source | Key | What it is the best source for |
|--------|-----|-------------------------------|
| Wikipedia | — | The *lead image* of the matching article: the one picture an encyclopaedia chose to represent the topic. Reaches Commons files through the local wiki, so it works where Commons itself is blocked. |
| Wikimedia Commons | — | Labelled diagrams: circuits, field lines, the parts of a flower. |
| Wellcome Collection | — | The human body and science history — skeleton, teeth, organs, orreries. |
| iNaturalist | — | Living things, identified by naturalists. Plants, minibeasts, habitats. |
| Smithsonian | optional | Specimens and fossils, for evolution and inheritance. CC0 records only. |
| NASA | — | Space and Earth: planets, the Moon, weather from orbit. Public domain. |
| Openverse | optional | One search across Flickr, museums and the rest of the CC web. |
| Pixabay / Pexels | optional | Everyday objects no archive collects — a lunchbox, a bus, a pencil case. |

**Licences.** Only public domain, CC0, CC-BY, CC-BY-SA and the Pixabay/Pexels terms are printed.
Non-commercial and no-derivatives are refused before anything else is considered — these sheets
sit behind a subscription, and `CC BY-NC` contains `BY` as a whole word, so the refusal is tested.
Every stored picture keeps its licence and attribution in a `.json` beside it.

**Nothing is depended on.** Each source answers for itself and a failure is one source: the chain
carries on, and behind all nine, generation means the question still gets a picture. A source that
returns nothing five times running is set aside for the rest of the process, so a library that is
blocking us stops costing the full timeout on every picture of every sheet.

**Broadening.** A subject is tried in up to three forms, most specific first — "a British two pence
coin", then "two pence coin", then "coin". English puts the head noun last, so dropping words from
the front generalises without changing what is being asked for, and every form is a subset of the
original words. Relevance is scored against the form actually used, and a picture that matches less
than a third of it is refused: the question still reads without a picture, but a child looking at an
unrelated photograph is actively misled.

**The picture is looked at before it is printed.** Ranking compares *words* — what the question
asked for against whatever title a library gave its picture — which catches a beach offered for a
question about coins and is wrong about everything a title does not say. So the chosen picture is
shown to the model with the subject, and the model is asked whether it shows that. A no moves on
to the next candidate on the shortlist (three per subject), and when they are all refused the
picture is generated instead. The check **fails open**: if the model is unavailable or answers
neither yes nor no, the picture is kept, because losing the verification must never mean losing
every illustration on the sheet. `PICTURE_CHECK_ENABLED=false` turns it off.

**What is never fetched.** Anything whose answer depends on the picture — a shape to count sides on,
a clock to read, a rectangle to measure, a fraction to shade. Those are drawn, from the same numbers
the answer is computed from. A photograph of "a hexagon" is a hexagon only if we are lucky, and a
worksheet cannot be lucky.

## Acceptance (Phase 1)

- Generates a 20-minute mixed GCSE Maths worksheet with verified answers in < 30 s p95 (warm cache < 2 s).
- 0 unverified maths answers shown to users (unverifiable → question regenerated or dropped with count preserved).
- PDF and answer PDF download; saved worksheets listed with filters; quota enforced; all states covered by tests.
