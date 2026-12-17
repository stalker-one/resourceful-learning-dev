# Sprint roadmap

Sprints are GitHub milestones; this page is the human summary and the order of work. Two tracks run in parallel after Sprint 0, split by directory: **client** (@haseeb-io670 — all of `client/`: Sprint 1 UI, then client wiring of every feature) and **server + engine + infra** (@Aliyan-12 — all of `server/` and `engine/`: #27 restructure → Sprint 3 engine → Sprint 2 backend → tool engine + server modules). Ownership rules and the side-by-side timeline: `docs/workflow/ownership-and-sprints.md`. They join in Sprint 4.

| # | Sprint | Target | Track | Issues |
|---|--------|--------|-------|--------|
| 0 | Foundation, Security Hygiene & Docker | 2026-09-18 | both | #1 #2 #3 #4 #5 #6 #7 #8 #9 #10 |
| 1 | UI Redesign & Design System | 2026-10-16 | UI | #11–#26 |
| 2 | Backend Hardening (Auth, RBAC, Security, Optimisation) | 2026-11-06 | server (Aliyan) | #27–#39 |
| 3 | AI Engine Core & Resource Hub Sync | 2026-10-16 | engine | #40–#51 |
| 4 | Phase 1 Tools: Worksheet Builder, My Exam Plan, Test Me in 5 | 2026-11-27 | both | #52–#62 |
| 5 | Tools Wave 2: Revision Roulette, Word Quest, Daily Challenge | 2026-12-18 | both | #63 #64 #65 |
| 6 | Tools Wave 3: Mistake Bank, What Should I Revise, Smart Flashcards | 2027-01-22 | both | #66 #67 #68 #69 |
| 7 | Tools Wave 4: Quiz Battle & Parent Tools | 2027-02-12 | both | #70 #71 |
| 8 | Security Testing | 2027-02-26 | both | #72 #73 #74 #75 |
| 9 | End-to-End Flow Testing | 2027-03-12 | both | #77 #78 #79 #80 |
| 10 | Production Release v1.0 | 2027-03-19 | both | #81 #82 #83 |
| 11 | AI Tutor (chat) | 2027-04-16 | both | #84 |
| — | LessonStudio — Teacher planning tool (release 1.5.0) | 2026-12 | Aliyan, all three services | #1234–#1241, #1250 |

## Sprint 0 — Foundation, Security Hygiene & Docker

Goal: a safe, reproducible base. Nothing else starts until #2 and #3 are merged.

| Issue | Title | Owner |
|-------|-------|-------|
| #1 | Development workflow: CONTRIBUTING, CI, templates, CODEOWNERS, docs skeleton | Aliyan |
| #2 | Purge committed secrets, rotate credentials, rewrite history | Haseeb (owner) |
| #3 | Remove hardcoded seed credentials; env-driven bootstrap | Haseeb |
| #4 | Branch protection and repository settings | Haseeb (owner) |
| #5 | Remove SIP/telephony dead code and unused client helpers | Haseeb |
| #6 | Resolve npm audit findings; make lint + audit blocking | Haseeb |
| #7 | Docker Compose stack (client, server, engine, Mongo, Postgres/pgvector, Redis) | Aliyan |
| #8 | AI engine service skeleton | Aliyan |
| #9 | TypeScript toolchain (client + server) | Haseeb |
| #10 | Feature registry and feature flags | Haseeb |

## Sprint 1 — UI Redesign & Design System (Haseeb)

Goal: the product looks like the mockups, every tool has a working UI on mock data, marketing/admin/Skill Quest restyled, no inline styles, TS for new code.

#11 design tokens · #12 UI kit + gallery · #13 app shell · #14 MSW mock layer · #15 curriculum picker · #16 tools hub · #17 Worksheet Builder UI · #18 My Exam Plan UI · #19 Test Me UI · #20 Revision Roulette UI · #21 Word Quest UI · #22 marketing restyle · #23 auth pages · #24 Skill Quest decomposition/restyle · #25 admin restyle · #26 a11y + responsive QA.

## Sprint 2 — Backend Hardening (Aliyan, after #27 and Sprint 3 core)

Goal: one session model, RBAC + schools, verified emails, Google sign-in, hardened middleware, server-side learning profile, engine gateway, tests, OpenAPI, performance.

#27 restructure to core + modules (done first, in parallel with Sprint 1) · #28 unified session/refresh · #29 RBAC · #30 schools & links · #31 email verification/reset · #32 Google OAuth · #33 security middleware · #34 One Learning Profile · #35 engine gateway · #36 platform/school admin management · #37 server test suite · #38 OpenAPI · #39 performance. Haseeb wires the auth/admin screens on the client side as part of #23/#25 follow-ups once the APIs exist.

## Sprint 3 — AI Engine Core & Resource Hub Sync (Aliyan, parallel with Sprint 1)

Goal: the engine can mirror the hub, retrieve slide content, call Gemini safely and run the generate → validate → repair pipeline for any tool with caching and budgets.

#40 core + pgvector + migrations · #41 hub curriculum sync · #42 curriculum read API · #43 resources sync + RAG · #44 LLM provider · #45 prompt registry · #46 generation pipeline + validators · #47 cache + budgets · #48 tool registry + scaffold · #49 async jobs + SSE · #50 observability · #51 engine test suite.

## Sprint 4 — Phase 1 Tools (both)

Per tool: engine (Aliyan) → server module (Aliyan) → client wiring (Haseeb); PDF renderer (Aliyan); e2e smoke (Aliyan).

| Tool | Engine (Aliyan) | Server (Aliyan) | Client (Haseeb) | Other |
|------|--------|--------|--------|-------|
| Worksheet Builder | #52 | #54 | #55 | #53 PDF renderer |
| My Exam Plan | #56 | #57 | #58 | |
| Test Me in 5 | #59 | #60 | #61 | |
| Cross-cutting | | | | #62 e2e smoke + spec sign-off |

## Sprints 5–7 — Tool waves (epics, broken down when the sprint starts)

Each tracker has three children: engine (Aliyan) → server (Aliyan) → client (Haseeb).

- Sprint 5: #63 Revision Roulette (#104 / #124 / #105) · #64 Word Quest (#106 / #125 / #107) · #65 Daily Challenge (#108 / #126 / #109)
- Sprint 6: #66 Knowledge Health (#133 / #134) · #67 Mistake Bank (#110 / #127 / #111) · #68 What Should I Revise (#112 / #128 / #113) · #69 Smart Flashcards (#114 / #129 / #115)
- Sprint 7: #70 Quiz Battle (#116 / #130 / #117) · #71 Parent Weekly Brief + Parent Hub (#118 / #131 / #119)

## Sprint 8 — Security Testing

#72 enforce scanning (semgrep, SBOM) · #73 auth/RBAC/tenancy adversarial suites · #74 engine prompt-injection & safety corpus · #75 ZAP baseline + threat model.

## Sprint 9 — End-to-End Flow Testing

#77 staging environment · #78 Playwright per role · #79 load tests + tuning · #80 bug bash.

## Sprint 10 — Production Release v1.0

#81 release pipeline (GHCR → VPS) · #82 production operations (TLS, backups, monitoring, object storage) · #83 release v1.0 cutover.

## LessonStudio — Teacher planning tool (1.5.0)

Built to the client's Google Slides designs (slides 11–43), one issue and PR per part, each stacked on the one before: #1234 shell, teaching profile and Today → #1235 class profiles → #1236 timetable → #1237 AI lesson planner → #1238 My Lessons → #1239 templates (built-in Word layouts, school Word/PowerPoint) → #1240 schemes of learning → #1241 lesson evaluations → #1250 guides. Spec: `docs/tools/lesson-studio.md`. Behind the `lesson-studio` flag, gated like `exam-plan`.

## Sprint 11 — AI Tutor

#84 AI Tutor tracker: engine #120 → server #132 → client #121 (RAG chat, I Don't Get It, Ask My Notes).

## Backlog (not yet scheduled)

Revision Rescue · Boss Battle · Beat Your Parent · Help My Child · Homeschool Day Planner · Resourceful Boggle · Focus Timer · Revision Playlist · Exam Readiness Score · GCSE Grade Roadmap · Homework Scanner · Mark My Answer · Exam Question Generator · Exam Paper Autopsy · Notes → Revision Pack · TV mode / phone controllers · Knowledge Garden / City · Weekly missions. Each becomes a `docs/tools/<key>.md` spec + epic when scheduled.

## Working agreements

- Start a sprint by reviewing its issues together, confirming owners, and moving cards to *Ready*.
- Mid-sprint additions go to the backlog unless they are P0.
- End a sprint with a release PR (`dev → master`) when the increment is shippable, otherwise carry over explicitly (move the milestone, comment why).
