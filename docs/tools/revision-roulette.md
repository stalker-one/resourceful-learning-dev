# Revision Roulette

*Don't know what to revise? Spin.* Feature key: `revision-roulette`. Phase 2 (Sprint 5).

## Flow
1. **Overview** (`/roulette`) — the pictured banner sits a step below the nav, with the back chip inset from the top of the artwork, then four pastel reason cards (game, forgotten topics, Skill Quest, quick revision) (#521). The page is the wheel builder itself: *Build my wheel* or *Surprise me* (a wheel from the learner's own year, spun straight away).
2. **Build your wheel** (`/roulette/build`) — subject tabs, topic chips with an add button, and a *Selected (n/5)* panel with removal and *Clear all*. A wheel is 3–5 topics; segment labels stay screen-upright and the top pointer is a white tip (sky outline) aimed into the winning segment (#456, #459, #530).
3. **Spin** (`/roulette/spin`) — the desk scene (`/revision roullet-wheel.png`) fills the whole wheel band edge to edge, behind the title, the wheel and the customise card. The back link sits on that scene, a step below the nav. Candy-coloured wedges keep an upright icon and fitted topic (clipped to the wedge), a still centre globe, a gradient *Spin the Wheel* control, and a full-viewport confetti burst when it lands (#530).
4. **Result** — *Your revision pick is…*: the topic, where it sits, the recommended time and difficulty, one way in, and *Spin again* / *Edit wheel*.
5. **Keep going** — one panel: spins today, XP earned, a horizontal row of recent picks, *Try a new wheel*, and *Useful for…*.

The segments are the learner's chosen topics, not their subjects (#198). What the screens call a *topic* is a curriculum **unit** ("Algebra", "Forces") — the grain the client's chips show; the spin then lands on one specific thing to revise inside whichever segment wins, weighted towards weak and not-recently-practised topics.

## Contracts

`POST /api/roulette/spin { subjectIds, unitIds, minutes, keyStage, yearGroup, excludeTopicIds }` (`unitIds` are the wheel's segments, up to 5; empty means "anything from those subjects") → the server adds the learner's weak topics (signed user context) and the topics they practised this week → engine `POST /tools/revision-roulette/spin` → `{ subjectId, subjectName, unitId, unitName, topicId, topic, task: { kind, minutes, activity: { type, ref, url }, blurb }, didYouKnow, reason }`. The server stores the spin and answers with its `id`.

`POST /api/roulette/spins/:id/complete` → `{ status, xpEarned }` (a minute of revision is a point of XP).
`GET /api/roulette/history?limit=` → recent spins.

Selection is deterministic arithmetic over rows in PostgreSQL; the model is only ever used for the "Did you know?" line, and never while the learner waits.

## Engine module (`engine/app/tools/revision_roulette/`) — shipped in #104

| File | Role |
|------|------|
| `schemas.py` | `SpinInput` (subjects, minutes, curriculum position, `excludeTopicIds` for this sitting, `recentTopicIds` from the profile) and `SpinResult` (the topic, the task and why it came up). |
| `service.py` | `candidates` (every topic the chosen subjects offer at that key stage and year, from the `rh_*` mirror), `weigh`/`choose` (weighted draw: a weak topic counts 4.0, an untouched one 1.8, one practised this week 0.3 — each with the sentence shown under the card), `compose_task` (a task that fits the time and opens a page that exists), `spin` and `warm_blurb`. |
| `models.py` | `roulette_blurbs`: one cached line per topic and prompt version, written with `ON CONFLICT DO NOTHING` so two cold spins cannot fight over the row. |
| `prompts.py` | `roulette.blurb@1` — one sentence, at most 25 words, no invented facts. |
| `router.py` | `POST /spin` (answers from PostgreSQL), `GET /info`. A cold topic is served a line built from the curriculum and the model is asked for a better one in a **background task**, after the response has gone out. |

**The link carries the whole curriculum position**, so the tool it opens needs nothing typed back in: `keyStage`, `yearGroup`, `subjectId`, `unitId`, `topicId`. Choosing a year before spinning is optional (#282), so the year comes from the unit the wheel *landed on* rather than from the request — `rh_availability` says which year each unit is published under, and no unit in the mirror sits in more than one year within a key stage. Reading the request instead left Test Me pre-filled except for Year (#400). The lookup is a separate query from the candidate pool on purpose: a unit published under two key stages has two availability rows, and joining it in would put its topics on the wheel twice.

Task composition maps time to what the product can actually open today: 5 minutes → five questions in Test Me, 10 → ten questions, 20 → a worksheet to work through. Roughly one spin in six is dressed up as a **mystery challenge**, which still links to the same real activity. Flashcards and videos are in the flow above but are not built yet, so the wheel never promises them.

## Server module (`server/src/modules/revision-roulette/`) — shipped in #124

- Relays the spin through the engine gateway, stores it in `roulette_spins` (so "spin again" can exclude what was just offered and a challenge can be completed later), and records the completion on the learning profile.
- `learningProfile.getProfileSignals` answers both of the wheel's questions — what the learner is weak on and what they practised this week — in **one** read of `learning_mastery`, cached for 60 seconds because a sitting is several spins.
- Completion writes a `challenge.completed` activity with the topic and the XP; marking of the task itself happens in whichever tool the learner opened.

## Client (`client/src/features/revision-roulette/`)

Built on the shared UI kit, on the client's screens in `docs/design/2026-09-24-client/revision-roulette.jpg`.

| Page | What it is |
|------|-----------|
| `RouletteOverviewPage` (`/roulette`) | Headline, four benefit tiles, an illustrative wheel, and the two ways in. *Surprise me* loads the learner's subjects, takes a spread of topics across them and spins without asking anything. |
| `RouletteBuildPage` (`/roulette` and `/roulette/build`) | Shared `ToolBanner` with `/revision-roullett-new-bnr.png` (clear left panel, `clearCopy`, Past Papers–scale title inset from left/bottom — #469 / #473 / #475; no tip overlay), stacked *Revision / Roulette* title and the spin line on the left, four pastel reason cards under it (#536). Subject cards and topic chips from `GET /api/curriculum/subjects` and `/units` for the learner's key stage and year, a searchable list, and the *Selected (n/5)* panel. *Spin the wheel* stays disabled under three. |
| `RouletteSpinPage` (`/roulette/spin`) | The stage, the `aria-live` status ("Spinning…" → "Landed on …"), the result card and *Keep going*. |

`segments.ts` is the only place that talks to the curriculum; `wheel.ts` does the geometry and `segmentIndexFor` maps a result back to the slice it belongs to. The rotation is an inline transform with a CSS transition, and each spin of a sitting adds five more turns so *Spin again* always turns forwards. `prefers-reduced-motion: reduce` skips the animation and the confetti; a missed `transitionend` is caught by a timeout, so the card always arrives. The wheel lives in `sessionStorage` (`revision-roulette.draft`). Enable the UI with `VITE_MOCK_API=true`.

## Acceptance
Spin answered from the database with no model call on the hot path (measured ~0.7 s server side, most of it the round trip to a remote MongoDB); the segments are the learner's own topics; the wheel is keyboard-accessible with a reduced-motion fallback; every task links to a real activity; completions record XP and feed the activity log. A wheel of five segments does not run out: once every topic on it has come up, the next spin goes round again rather than failing.
