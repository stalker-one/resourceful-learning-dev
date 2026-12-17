# Skill Quest quiz (`skill-quest-quiz`)

The end-of-topic quiz a learner takes from a Skill Quest topic, **generated from the curriculum
instead of typed in** (#638).

## Why

The quiz used to be whatever an admin entered in the Content Manager — stem, four options, which
one is right, an explanation — for every topic, by hand. Typing it is hard enough that most topics
had no quiz at all, and `GET /api/skillquest/topic/:id` returned `quiz: null` for those, so **the
"Start quiz" button only existed where somebody had done the work.** Nothing checked that a typed
question was right, on-curriculum, or even answerable.

Now the questions come from the position the admin hub already holds — key stage, year group,
subject, unit, topic — the way Test Me in 5 works, and every topic has a quiz.

## Where the curriculum comes from

Test Me in 5 takes **Resource Hub ids** and resolves the labels from the PostgreSQL mirror. Skill
Quest's curriculum is the admin Content Manager's, in MongoDB, which `CLAUDE.md` says it keeps. So
this tool takes the **labels** and the server resolves them, walking
`Topic → Unit → SchoolSubject → Grade → KeyStage`. Nothing new reads a Mongo curriculum table that
did not already own one.

## Engine (`engine/app/tools/skill_quest_quiz`)

Stateless: it generates and keeps nothing. The pool belongs next to the curriculum it came from.

| Route | What it does |
|-------|--------------|
| `GET /tools/skill-quest-quiz/info` | key and version |
| `POST /tools/skill-quest-quiz/generate` | `{ labels, count, difficulty, avoid }` → questions **with** their answers |

**Multiple choice only** — four distinct options, one right. The quiz screen and its local choice
shuffle assume exactly that, so marking stays deterministic: no judge call, no short answers.

A question is thrown away (`keep_valid`, not a retry — a batch is a bag of questions) when it has
the wrong number of options, two options that say the same thing, a `correctIndex` that points
nowhere, an `answer` that disagrees with the option `correctIndex` names, no explanation, maths
that does not check out, a reading age above the key stage, or anything the safety validator
objects to. If **nothing** survives, the call fails with `SKILL_QUEST_QUIZ_EMPTY_BATCH` rather
than answering with half a quiz: a learner is marked against these automatically and never gets
to argue, so a wrong answer key is worse than a missing question.

### Questions with a picture (#911)

A Year 1–2 quiz went out asking *"How many stars can you see?"* over four numbers and an empty
card. Nothing in the contract carried a picture, so the model wrote the question anyway and the
child guessed. Two more went with it: *"Which group has fewer items?"* and *"Which picture shows
exactly 6 circles?"*.

The fix separates **what the question tests** from **how it is drawn**:

- The model fills in `visual` — `renderType` plus the numbers for it (`counting_objects`:
  `object`, `count`, `columns`; `compare_groups`: `groupLabels` + `groupCounts`; `number_line`;
  `fraction_bar`). For *"which picture shows…"* questions it fills `optionCounts` instead: one
  count per option, so the picture sits on each choice rather than above all four.
- The browser draws it, in `client/src/features/quiz/components/QuestionGlyphs.tsx`. **No image
  model is asked for an exact quantity**, because none can be held to one. Eight stars appear
  because the browser counts to eight.
- Because the count is a number we hold, `visuals.py` re-derives the answer and refuses the
  question if the key disagrees: a grid of 8 whose answer says 9, a comparison whose smaller group
  is not the one marked right, two option pictures showing the same count, a stem that asks for
  neither more nor fewer. And a stem that promises a picture (`demands_visual`) with no `visual`
  at all is `MISSING_VISUAL` — dropped, not shown.

The same test runs again on the server (`visuals.ts`) on the way into the pool **and** on the way
out of it, because the pool outlives the prompt that filled it. `PROMPT_VERSION` moved to
`skill-quest-quiz.topic@2`, which is also what retires the pools full of `@1` questions: the pool
is keyed on it, so those rows are simply never read again.

## Server (`server/src/modules/skill-quest-quiz`)

**A quiz is ten questions.** `QUESTIONS_PER_QUIZ` is the only number: the pool target is three
times it, the top-up threshold twice it, and a cold topic generates it plus two. Changing the
length of a quiz is one line.

Mounted on `/api/quizzes` **ahead of** `legacy/routes/quizzes.js`, which keeps the same paths.

| Route | What it does |
|-------|--------------|
| `GET /api/quizzes/:id` | ten questions, answers withheld, plus `sessionId` |
| `POST /api/quizzes/:id/attempt` | mark, record the attempt, move the learner's progress |
| `GET /api/quizzes/:id/attempt/last` | the score the topic page's mastery badge shows |

`:id` is whatever is already in the url — an admin `Quiz` **or** a `Topic`:

- an existing `Quiz` keeps its id, so every link, bookmark and shared url still works; its
  hand-typed questions are ignored and left in the database untouched,
- a `Topic` id works directly, which is how a topic nobody built a quiz for gets one.

Two collections, for two lifetimes:

- **`TopicQuizPool`** — the questions we have for a topic and band. Shared by every learner, kept,
  and topped up **in the background** when it falls below `POOL_MIN` (two quizzes' worth). The
  second child on a topic waits for nothing, and a retake is ten sampled afresh rather than the
  same ten again — which is why `POOL_TARGET` is three quizzes and not two. A pool whose topic has
  since been renamed or moved is dropped, because its questions are about somewhere else.
- **`TopicQuizSession`** — the ten one learner is answering, with the answers, expiring after six
  hours. Marking reads these and nothing the browser sends, and an abandoned quiz cleans itself up.

Behaviour worth knowing:

- **A cold topic generates only what the learner is about to answer.** `COLD_BATCH` is the quiz
  plus two spare, not a whole pool — asking for the pool made the first learner on a topic wait
  for three times the work they were about to do. The rest is filled behind them, so the second
  learner and the retake wait for nothing (#698). The two spare cover a question failing
  validation; ask for exactly ten and one rejection becomes `QUIZ_NOT_READY` for somebody
  mid-click.
- **The top-up is detached and cannot fail the request it rode in on.** Writes are single atomic
  `$push … $slice` updates rather than load-mutate-save, because the background work and a second
  learner can touch the same pool row at once. `setBackgroundRunner` lets a test await that work
  instead of racing it.
- **A refresh mid-quiz returns the same questions.** Losing your place because the page reloaded
  is not something a ten-year-old forgives, and it would also pay for a second generation.
- **Submitting twice is refused** (`409 QUIZ_SESSION_EXPIRED`), as is submitting with no session.
  **Try again** on the results screen must `GET /api/quizzes/:id` again (uncached) so a new
  session opens — clearing local answers alone leaves Finish stuck on Submit failed (#767).
- **A generation failure with a usable pool is not an error** — the learner gets their quiz. With
  nothing to serve it is `503 QUIZ_NOT_READY`, which says so plainly.
- Progress is simpler than it was: a generated quiz always knows its topic, so `SkillProgress`
  lands on it directly. The legacy route had to guess — find a `Skill` by quiz id, or failing that
  award every topic in the unit.

## Client

**No change** to how a learner starts a quiz. `GET /api/skillquest/topic/:id` now always returns a
`quiz` entry (the admin quiz's id where there is one, else the topic's own), and `TopicPage`
already navigates to `/quiz/:id` off `topic.quiz.id`. `forLearner` returns `{ text, choices,
imageUrl }` — the same shape the legacy route returned. After submit, the API returns
`{ attempt, review }` so the results screen can show each question as right or wrong (your answer,
correct answer, explanation). Generated retries sample a **fresh** set from the pool, so reading
the review does not make the next attempt an easy 100% on the same stems.

### How it looks, by year (#144)

`quizTone` already picked one of five looks — `y12`, `y34`, `y56`, `y79`, `gcse` — from the topic
year, then the key stage, then the learner profile. Two things were missing.

**Motion.** The runner had none at all: `Quiz.module.css` contained no animation of any kind. The
three younger tones now get a question that *arrives* rather than appears, and an option that
acknowledges a tap. `y79` and `gcse` get neither — somebody working against a clock is not helped
by the page moving, and a GCSE paper that bounced would read as a toy. At
`prefers-reduced-motion` all of it stops, in every tone.

**A picture that helps answer the question.** `questionVisual(text)` reads the question and draws
one of three things as inline SVG, from the question's own numbers:

| Shape | When | What it draws |
|---|---|---|
| Counters | Small addition, both numbers ≤ 10 | Two groups of dots with a gap — the gap is the point |
| Number line | Addition or subtraction landing inside 0–20 | The line, with the jump drawn on it |
| Fraction bar | "a quarter of 8", "3/4 of 12", "two thirds" | One bar in equal parts, some shaded |

**It declines far more often than it draws, on purpose.** A visual that shows the wrong thing is
worse than none, because a child will trust it and count the wrong things — so a subtraction that
would go below zero, a fraction greater than one, numbers too big for a readable line, and
anything that is not arithmetic all return `null` and the card shows nothing. Fractions are
checked before sums, because "a half of 8" also contains two numbers and would otherwise be drawn
as an addition, answering a different question entirely.

It never appears alongside a real diagram — the question already has the picture it was written
with — and never for `y79` or `gcse`. A question at that level that needs a figure ships one.

## The flag

`skill-quest-quiz` defaults **off**. With it off, the legacy route serves the hand-typed questions
exactly as before and the topic page hides the button where no admin quiz exists — so the way back
is one line in `core/features/catalogue.ts`, with nothing to migrate or restore.

## Still typed by hand

`GET /api/skillquest/quiz?unitId=` — the **unit-level** quiz — still looks for an admin `Quiz` and
404s without one. Only the topic quiz is generated so far.

## Topic lesson engagement (client)

Before the generated quiz unlocks, each lesson section the topic actually has (video, slides,
worksheet) must be **engaged for at least 90 seconds** while that section is open
(`TOPIC_PART_MIN_SECONDS` in `client/src/core/skill-quest/topicEngagement.ts`) **or** the learner
taps **Mark complete**. Video, slides and worksheet each show a tinted progress row (avatar, timer,
bar, Mark complete). After a tap the **same bar stays on screen**, filled, with **Undo** in case it
was a mistake. Time still accrues in the background. The quiz tab shows which
sections still need time before **Start Quest Quiz** unlocks. The topic sidebar **Mastery** bar
rises **25% per section** that is done; **100%** means **sub unit complete** — a **100% quiz score**
after those sections are done.

## Tests

- `engine/app/tools/skill_quest_quiz/tests/` — what a question must pass to be markable, wrong
  arithmetic blocking a maths question, what the prompt is told, ids rewritten so batches pool
  together, an unusable batch failing rather than half-generating, and the route with its secret.
- `server/src/modules/skill-quest-quiz/skill-quest-quiz.test.ts` — resolving a quiz id and a topic
  id to the same curriculum position, no answer reaching the browser, admin questions ignored and
  untouched, a refresh resuming, the pool reused for the next learner, `503` when nothing can be
  generated, marking against the stored questions, invented answers scoring nothing, a retake
  differing, double submission refused, and the mastery badge after a pass.

## Results screen

The Skill Quest quiz Well done card sits on a sky wash with a 3-D mascot
(`/art/mascot/celebrating.png` / `encouraging.png`) overlapping a trophy card, score bar, correct /
incorrect / time tiles, XP, and Back / Try again / Continue / **Review answers**. Review lists every
question with right/wrong, the learner's answer, the correct answer when they missed, and the
explanation.

## Year-band UI (#760)

The runner chrome follows the topic year (then the saved learner year, then key stage):

| Band | Years | Look |
|------|-------|------|
| `y12` | 1–2 | Playful colour, large type, soft cards |
| `y34` | 3–4 | Visual but calmer |
| `y56` | 5–6 | Less decoration, clearer MCQs |
| `y79` | 7–9 | Clean modern |
| `gcse` | 10–11 / GCSE | Exam paper layout, muted chrome, no confetti |

Before the first question, learners see a **ready screen** (age-banded copy, facts, Start Quiz /
Back to Lesson) as a centred card with **no side mascot**. The questions runner uses the classic
two-column layout (title, meter, side rail) for every year band; choice cards still adapt lightly
by tone. Question **content** is unchanged.

Admin quiz generation from PowerPoint/worksheet, smart validation, question banks, fresh retries
and unit mastery assessments are tracked separately — they are not part of this client chrome PR.
