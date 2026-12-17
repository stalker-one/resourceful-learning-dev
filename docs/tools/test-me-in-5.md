# Test Me in 5

*5 minutes? See what you know.* Feature key: `test-me`. Phase 1.

## User flow

1. Pick **Year → Subject → Topic** (curriculum picker) **or** tap **"Test my weaknesses"** (topics from the learning profile).
2. **Five rapid questions** (mixed MCQ / short numeric / true-false), one at a time, optional 60-second-per-question timer, immediate right/wrong feedback with a one-line explanation.
3. **Results**: score, time, per-question explanation, XP earned, streak update, **Recommended Skill Quest** topic (or worksheet / flashcards when available), "Test again" with fresh questions, "Practise my mistakes" (Sprint 6 hook).

## Contracts

Server `POST /api/test-me/sessions` → engine `POST /tools/test-me/generate`

```json
{ "curriculum": { "keyStage": "KS3", "yearGroup": "Year 8", "subjectId": 5, "unitId": 88, "topicId": 210 }, "mode": "topic", "count": 5, "excludeQuestionIds": ["…"] }
```

**A topic or a unit** (#1109). `topicId` is optional: send `unitId` alone and the test covers the
whole unit, pooled under its own scope so a unit's questions and a topic's can never be served for
each other. A whole-unit question carries no `topicRef`, so it contributes no weak spots — those
are recorded per topic, and filing one against a topic the learner never chose would be a lie.
The server stores it as `topicRef: null` (#1208), and a missed question's recommendation is a
worksheet on the same unit (`topicId: null`).

Engine returns `{ questions: Question[5] }` (shared question contract; answers included but the server strips them before sending to the client and keeps them for marking). Client `POST /api/test-me/sessions/:id/answers` per question → server marks deterministically (numeric tolerance / option id / normalised short text; ambiguous short answers fall back to an engine `POST /tools/test-me/mark` call) → `GET /api/test-me/sessions/:id/results`.

## Engine module (`engine/app/tools/test_me/`) — shipped in #59

Five questions come from a **question pool held in PostgreSQL** (`test_me_questions`, one row per
question), not from a fresh generation each time: the first test on a topic pays for one model
call, every test after it is a query.

| File | Role |
|------|------|
| `schemas.py` | `TestMeInput` (curriculum or weakness mode, count, band, `excludeQuestionIds`), `TestMeQuestion` (the shared question contract plus the one-line `explanation` the results page shows) and `TestMeSession` (the questions and which pool they came from). |
| `models.py` | The pool as rows, so the database does the work: `sample_questions` draws with `ORDER BY random()` while excluding what the learner just saw, `pool_size` spots a thin pool without loading it, `existing_stems` feeds the "do not repeat these" prompt, and `times_served` / `times_correct` accumulate per question. A unique index on (topic, prompt version, question id) makes top-ups idempotent. |
| `prompts.py` | `test-me.pool@1`: quick recall questions with one unambiguous answer, an explanation each, four distinct MCQ options, and an `expression` behind every numeric answer. A separate rubric prompt marks free text. |
| `service.py` | `ensure_pool` (generate or top up towards 25, keeping only questions that pass validation), `build_session` (sample per topic, shuffle, return), `record_results` (the counters) and `mark` (the judge). Validation reuses the shared checks — MCQ options, near-duplicates, reading age, safety/PII and maths verification; on a maths subject an unverifiable answer is blocking, so a wrong question never enters the pool. |
| `router.py` | `POST /generate` (the curriculum position is checked against the mirror first), `POST /mark`, `POST /outcomes` (the server posts a finished session's verdicts), `GET /info`. |

**Weakness mode** reads `weak_topic_ids` from the signed user context (the server resolves them
from the learning profile) and draws across up to three topics at once; with none it answers
`422 TEST_ME_NO_TOPICS` rather than guessing a topic.

A pool is keyed by prompt version, so changing the prompt starts a fresh pool instead of mixing
question styles. Questions are returned **with** their answers: the server keeps those for marking
and never forwards them to the browser.

## Server module (`server/src/modules/test-me/`) — shipped in #60

| Route | What it does |
|-------|--------------|
| `POST /api/test-me/sessions` | Starts a test. Sends the engine every question id this learner has already been served (their last 20 tests on the topic), so a second test is a new test. Weakness mode adds `weak_topic_ids` to the signed user context. |
| `GET /api/test-me/sessions/:id` | Resume: the questions, which are answered, and the curriculum names behind the ids. Answers and explanations never leave the server until a question is answered. |
| `POST /api/test-me/sessions/:id/answers` | Marks one answer (`marking.ts`) and returns the verdict, the right answer when it was missed, and why. |
| `GET /api/test-me/sessions/:id/results` | Score, time, XP, the topic streak, every question with what the learner said, and what to do next. |
| `GET /api/test-me/weaknesses` | The topics this learner keeps getting wrong — what the picker's "My weak spots" offers. |
| `GET /api/test-me/history` | Recent tests. |

- Marking is deterministic (`marking.ts`): an option index, a number with a tolerance at the learner's own precision, true/false words, or short text normalised for filler and word order. Only genuinely ambiguous text goes to the engine's judge.
- On completion: `learningProfile.recordAttempt(...)` (mastery, XP, streak), an activity entry, and the verdicts posted back to the engine's pool.
- The recommendation carries the whole curriculum position when the weak topic is the one just tested, so **"Practise this topic"** opens the Worksheet Builder already filled in; otherwise it points back at weakness mode.

## Client (`client/src/features/test-me/`)

Built on the shared UI kit (`client/src/ui`) — no bespoke controls.

Pages: `TestMePickerPage` (`ToolBanner` with `/images/tools/test-me-5-new-bnr.png`, `clearCopy`, larger left-side *Test Me in 5* — #477; mode / count / difficulty tiles; CurriculumPicker; tips rail; recent tests), `TestMeRunnerPage` (focused shell, progress + timer, one stage card for the question / feedback / Submit; keyboard 1–4 / Enter, `?timer=off` for an untimed run), `TestMeResultsPage` (score ring, XP, streak, question-by-question review, recommendation). Components: `QuestionCard` (MCQ / numeric / short / true-false; topic is not repeated as a badge — the page head already names it), `Timer`, `FeedbackBanner`, `ResultsSummary`, `RecommendationCard`. MSW mocks in `mock/`. Enable with `VITE_MOCK_API=true` (`/test-me`).

The picker's **Recently used** curriculum shortcuts and **Your last tests** rail are scoped to the signed-in learner (per-user `localStorage` key and session refetch on account change) so a parent opening a child's account does not inherit another user's shortcuts (#509). Mode / count / difficulty tiles use the shared `SegmentedChoice`, which stacks to a single column on narrow phones.

Maths is typeset with `ui/MathText`. A typed answer gets `ui/MathKeypad` only when symbols help — numeric answers, latex stems, or maths / chemistry / physics subjects — not for plain science word answers (#477). The strip is chosen from the curriculum position; symbols land at the caret and the answer box keeps focus.

## Acceptance (Phase 1)

- Session starts in < 1.5 s when the topic pool is warm; < 15 s cold. A learner who has worked through a topic's pool grows it instead of repeating questions, until it reaches 25.
- Marking is deterministic for MCQ/numeric; free-text marking returns within 3 s.
- Results recorded in the learning profile and visible in history; recommendation links to a real Skill Quest topic.
