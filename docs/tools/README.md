# Tool catalogue

Every tool is a standalone feature (see `docs/workflow/feature-module-standard.md`) with a spec in this folder. Curriculum context for all tools comes from the Resource Hub mirror (ADR-0002); learner context comes from the One Learning Profile on the server.

## Feature keys

Keys are kebab-case and identical on the client registry, `GET /api/features`, and later the engine tool registry. `FEATURES_ENABLED` is a comma-separated allowlist; when it is empty the server uses the defaults below (`tools-hub` and `worksheet-builder` on, other tools off).

| Key | Default | Notes |
|-----|---------|--------|
| `tools-hub` | on | Learner hub (`/tools`) + Sprint 0 admin demo (`/admin/tools-hub`, `GET /api/tools-hub`) |
| `worksheet-builder` | on | [spec](worksheet-builder.md) |
| `exam-plan` | off | [spec](my-exam-plan.md) |
| `learning-assistant` | on (shipped) | [spec](learning-assistant.md) — the RL Learning Assistant: a floating chat on learner and public pages that finds topics, resources, tools and help across every year, linking only to real pages; open to signed-out visitors, with a daily model allowance (#1254) |
| `lesson-studio` | off | [spec](lesson-studio.md) — teacher planning studio at `/lesson-studio` with its own shell: teaching profile, class profiles, timetable, three-step AI lesson planner, My Lessons, built-in and school Word/PowerPoint templates, schemes of learning and lesson evaluations that feed future planning; any role on a plan that includes it, the same gating as `exam-plan` (#1234–#1241) |
| `grade-calculator` | on (shipped) | [spec](target-grade-calculator.md) — marks needed for each grade, paper by paper, from AQA, OCR and Pearson Edexcel June boundaries (#1205); free when signed in (#1223) |
| `test-me` | off | [spec](test-me-in-5.md) |
| `revision-roulette` | off | [spec](revision-roulette.md) |
| `word-quest` | off | [spec](word-quest.md) |
| `daily-challenge` | off | [spec](daily-challenge.md) |
| `mistake-bank` | off | [spec](mistake-bank.md) |
| `revise-now` | off | [spec](what-should-i-revise.md) |
| `flashcards` | off | [spec](smart-flashcards.md) |
| `quiz-battle` | off | [spec](quiz-battle.md) |
| `parent-brief` | off | [spec](parent-weekly-brief.md) |
| `parent-hub` | on | [spec](parent-hub.md) — parent dashboard at `/parent`; not a tool; stays on even if `FEATURES_ENABLED` omit it (#436) |
| `teacher-hub` | on | [spec](teacher-hub.md) — teacher home at `/teacher`; stays on even if the allowlist omits it (#436) |
| `school-hub` | on | [spec](school-hub.md) — school / tuition centre dashboard at `/school`; stays on even if the allowlist omits it (#540) |
| `xp-system` | — | [spec](xp-system.md) — award rules while students learn; no page, no flag |
| `rewards-centre` | on | [spec](rewards-centre.md) — student `/rewards` + admin `/admin/rewards`; stays on even if the allowlist omits it (#438) |
| `leaderboard` | on | [spec](leaderboard.md) — student competition boards at `/leaderboard`; parents/teachers may view authorised children or classes; stays on even if the allowlist omits it (#544) |
| `english-hub` | on | [spec](english-hub.md) — GCSE English Learning Hub at `/english-hub`; admin `/admin/english-hub`; stays on even if the allowlist omits it (#436) |
| `referrals` | off | [spec](referrals.md) — a school's sign-up link at `/r/:code`, its own view at `/school/referrals`, every school at `/admin/referrals`; no tool, no money |
| `skill-quest-quiz` | off | [spec](skill-quest-quiz.md) — the Skill Quest topic quiz generated from the admin curriculum instead of typed in; with it off the hand-typed questions serve as before |
| `ai-tutor` | off | [spec](ai-tutor.md) |
| `billing` | — | [spec](billing.md) — Stripe Checkout from the pricing page and the subscription state it writes; no page, no flag |

Disabled keys omit the nav item, serve **Coming soon** on the client route, and return **404** from the feature’s API.

## Phases

| Phase | Sprint | Tools | Spec |
|-------|--------|-------|------|
| **1 — flagship** | 4 | Worksheet Builder · My Exam Plan · Test Me in 5 | [worksheet-builder](worksheet-builder.md) · [my-exam-plan](my-exam-plan.md) · [test-me-in-5](test-me-in-5.md) |
| **2 — discovery & games** | 5 | Revision Roulette · Word Quest (Hangman) · Daily Challenge | [revision-roulette](revision-roulette.md) · [word-quest](word-quest.md) · [daily-challenge](daily-challenge.md) |
| **3 — personalisation** | 6 | Mistake Bank · What Should I Revise? · Smart Flashcards · Knowledge Health | [mistake-bank](mistake-bank.md) · [what-should-i-revise](what-should-i-revise.md) · [smart-flashcards](smart-flashcards.md) |
| **4 — multiplayer & parents** | 7 | Quiz Battle · Parent Weekly Brief · Parent Hub basics | [quiz-battle](quiz-battle.md) · [parent-weekly-brief](parent-weekly-brief.md) |
| **5 — tutor** | 11 | AI Tutor (chat, I Don't Get It, Ask My Notes) | [ai-tutor](ai-tutor.md) |
| **Teacher planning** | LessonStudio milestone | LessonStudio: profile, classes, timetable, planner, My Lessons, templates, schemes of learning, evaluations | [lesson-studio](lesson-studio.md) |
| Backlog | — | Tutor Session Planner, GCSE Past Papers generator, Revision Rescue, Boss Battle, Beat Your Parent, Help My Child, Homeschool Day Planner, Boggle, Focus Timer, Exam Paper Autopsy, Mark My Answer, Notes → Revision Pack, … | one spec per tool when scheduled |

## Shared building blocks

- **Curriculum picker** (client `ui/CurriculumPicker` + `GET /api/curriculum/*`): Key stage → Year → Subject → Unit → Topic (→ Skill), exam board on KS4, "Use my weak areas" shortcut, recently used, and a `CurriculumSummary` chip row for review steps. Tools import the shared component — no feature-specific picker code. Selection is controlled (`useCurriculumSelection`) so it survives wizard steps. Until the live proxy exists, MSW serves the KS3/KS4 Maths + Biology tree from `client/src/mock/fixtures/` when `VITE_MOCK_API=true`.
- **Question bank contract** (engine schemas): `Question { id, type: mcq|short|numeric|worked, stem, options?, answer, marks, difficulty, explanation, topicRef, tags }` — every tool that produces or consumes questions uses it, so Test Me, Worksheets, Mistake Bank and Quiz Battle interoperate.
- **Attempt recording** (server `learningProfile.recordAttempt`): the single write path for results; feeds mastery, XP, streaks, Mistake Bank, parent briefs.
- **XP progression** ([xp-progression.md](xp-progression.md)): 500 XP per lifetime level, official trophies, weekly 300 XP goal (+50 once per UK week). Student Leaderboards (Friends / My Class / My Year / All Students) live on `/leaderboard` ([leaderboard.md](leaderboard.md)); awards stay on verified completion endpoints.
- **Recommendation** (server `learningProfile.getWeakAreas`, engine `revise_now` later): what to do next, linked into Skill Quest.
- **Rendering** (engine `render/`): RL-branded HTML → PDF for worksheets, answer sheets, plans, briefs.

## Design language (from product mockups)

Three-step wizards with a stepper, segmented choice groups (Purpose / Length / Difficulty), toggles for inclusions, a right-hand reassurance card ("Curriculum aligned · Automatically checked · Ready to print"), gradient primary CTA, handwritten taglines. Runners (games/tests) use a focused full-height layout with round/XP indicators. Tool pages share `ui/ToolBanner`: a bright artwork strip at the picture's own height (so the subject is not cropped), with "Back to Tools & Games" as a sharp surface chip on the picture, a stacked two-line name and the description on a light wash on the picture. See `docs/client/README.md` and `docs/client/accessibility.md` (axe + Lighthouse floors).
