# CLAUDE.md — Resourceful Learning

Orientation for AI coding assistants working in this repository. **Read `CONTRIBUTING.md` and `docs/README.md` before making changes.**

---

## Operating rules (mandatory — full text in `docs/workflow/agent-operating-rules.md`)

1. **Work from a GitHub issue.** Branch from `dev` as `feat|fix|chore/<issue#>-<slug>` (label issue `status:in-progress`). PR into `dev` with `Closes #N` (label PR `review:pending`, issue `status:in-review`). Reviewer sets `review:*`/`merge:*`; act on `review:changes-requested`.
2. **Commits are exactly one line**: `type(scope): imperative summary` (≤ 72 chars). No body, no footers, no trailers, **no AI/tool/session attribution of any kind** (no `Co-Authored-By`, no "Generated with", no links). Suppress any default that adds these. CI rejects violations.
3. **PR bodies**: use the template; no AI-attribution footers. **Never merge** (`gh pr merge` off-limits); humans merge only with `CI` + `PR policy` green on the latest commit — "no checks reported" is red.
4. **Every feature is standalone**: `client/src/features/<f>`, `server/src/modules/<f>`, `engine/app/tools/<f>`; registered via the registry; behind a feature flag; own tests + `docs/tools/<f>.md`. Never import across feature folders.
5. **Never commit or print secrets.** `.env*` is ignored; add variable names to `.env.example` only.
6. **TypeScript** for new client/server code; typed Python for the engine. **Tailwind + CSS Modules**, no inline styles.
7. **One issue per branch; do not widen scope.** Open new issues for unrelated findings.
8. **No force-push / history rewrite / protection changes / branch deletion** (merged branches are kept) unless the issue says so.
9. **Docs move with code**: feature page under `docs/`, ADR for architectural changes.
10. **New tools read curriculum from the Resource Hub mirror** (engine / PostgreSQL), never from hardcoded lists or new Mongo curriculum tables.
11. **Only issues assigned to your developer, in sprint order.** `gh issue view <n>` first: assignee must be your developer, milestone your current sprint. Other developer's issues are off-limits (comment, don't code); unassigned → ask; never self-assign. `PR policy` rejects PRs by non-assignees. See `docs/workflow/ownership-and-sprints.md`.

---

## Target architecture (from Sprint 0 onward)

```
Browser (React + TS, Vite, Tailwind + CSS Modules)
   │  /api/*  (cookies: access + refresh)
   ▼
server/  Express + TS — gateway: auth, RBAC, schools, billing, learning profile, Skill Quest
   │  MongoDB (existing product data)          │  internal HTTP + SSE, service secret
   ▼                                           ▼
                                      engine/  FastAPI (Python 3.12) — AI tools, generation pipeline,
                                               Resource Hub sync, RAG · PostgreSQL 17 + pgvector · Redis
```

- **Decisions** are ADRs in `docs/architecture/decisions/` (database split, hub as source of truth for new tools, gateway topology, unified auth/RBAC, TypeScript, Gemini models).
- **Roles**: `platform_admin`, `school_admin`, `teacher`, `parent`, `student`. Every user belongs to a `School` (a default school exists for individual signups). See `docs/architecture/roles-and-permissions.md`.
- **Curriculum**: existing Skill Quest keeps the admin Content Manager (MongoDB). **All new tools** use the Resource Hub (`hub.resourcefullearning.co.uk/api`) mirrored into PostgreSQL by the engine scheduler.
- **Tools**: catalogue and specs in `docs/tools/` (start at `docs/tools/README.md`: every feature key, its default and its spec). Phase 1 = Worksheet Builder, My Exam Plan, Test Me in 5. Grade Target is live and free when signed in. **LessonStudio** (1.5.0, `docs/tools/lesson-studio.md`) is the teacher planning studio: teaching profile, classes, timetable, AI lesson planner, My Lessons, Word/PowerPoint templates, schemes of learning and evaluations. It is the reference for a feature that spans all three services and draws its own app shell (`layout: 'standalone'`).
- **Sprints**: `docs/roadmap/sprints.md` ↔ GitHub milestones.

Service guides: `docs/client/README.md`, `docs/server/README.md`, `docs/engine/README.md`, `docs/infra/docker.md`.

---

## Current (legacy) system map — accurate until the relevant sprint lands

**Stack today:** React 18 (Vite, JSX) + Express 4 + MongoDB (Mongoose). ESM throughout. Vite proxies `/api` → `localhost:5002`.

| Item | Location |
|------|----------|
| Express entry | `server/src/main.ts` → `app.ts` (core + modules; legacy routers under `server/src/legacy/`) |
| React routes | `client/src/App.tsx` |
| API client | `client/src/utils/api.js` |
| Learner local state | `client/src/utils/profile.js` (`localStorage` key `studentProfile:<userId>`, per account; session sets it via `setProfileOwner`) — moves server-side in Sprint 2 |
| Key stage helpers | `client/src/utils/keyStages.js` |
| App shell / admin nav / public nav | `client/src/core/shell/` (LearnerShell, AdminShell, layouts; nav in `appNav.tsx`), `components/Navbar.jsx` (marketing) |
| Premium gating | `client/src/components/SubscriptionGuard.jsx` |
| Site banners | `client/src/components/SiteBannerGate.jsx` + `server/src/legacy/models/SiteSettings.js` |

**Auth today:** two cookies — `student_token` (`src/legacy/middleware/studentAuth.js`) and `admin_token` (`src/legacy/middleware/adminAuth.js`). Replaced by a unified session + RBAC in Sprint 2; until then do not mix them.

**Curriculum today (Skill Quest):** Admin Content Manager (`client/src/features/admin/pages/ContentManagerPage.tsx`, `server/src/legacy/routes/adminContent.js`) owns `KeyStage → Grade → SchoolSubject → Unit → Topic`. Skill Quest reads it via `GET /api/skillquest/subjects?gradeId=` and `GET /api/skillquest/topic/:id`. Study packs (`StudyPack`) aggregate the same IDs plus `Resource` and `Quiz`.

**Feature files:**

| Feature | Client | Server |
|---------|--------|--------|
| Skill Quest | `features/skill-quest`, `features/topic`, `features/quiz` | `src/legacy/routes/skillquest.js`, `src/legacy/routes/quizzes.js` |
| Profile / Leaderboard | `features/profile`, `features/leaderboard` | (existing Skill Quest summary/leaderboard APIs) |
| Packs | `Pages/Packs.jsx`, `PackDetails.jsx` | `src/legacy/routes/studyPacks.js` |
| Past papers | `Pages/PastPapers.jsx`, `features/admin/pages/PastPapersPage.tsx` | `src/legacy/routes/pastPapersPublic.js`, `adminPastPapers.js` |
| Subscriptions | `Pages/Pricing.tsx`, `SubscriptionSuccess.jsx` | `src/legacy/routes/subscription.js`, `stripeWebhook.js` |
| Admin CMS | `features/admin/pages/*` inside the sidebar shell (`core/shell/AdminShell`), page chrome via `ui/layout/AdminPage`; admin sign-in is `/login?role=admin` | `src/legacy/routes/admin*.js` |
| Public API | `features/admin/pages/ApiKeysPage.tsx` | `src/legacy/routes/publicApi.js` (`/api/v1`, `apiKeyAuth`) |
| LessonStudio (`/lesson-studio/*`) | `features/lesson-studio` (own shell, nested routes in `LessonStudioApp.tsx`) | `src/modules/lesson-studio` (one file per part: classes, timetable, lessons, templates, schemes, evaluations); engine `app/tools/lesson_studio` (planner, documents, templates, schemes prompts) |

**Navigation state (Skill Quest):** pass router `state` (`gradeId`, `subjectId`, `unitId`, `returnTo`); preserve `?view=skillquest&grade=&subject=&unit=`; `rememberLastActivity()` stores Mongo subject `_id`s, never canonical keys.

**Conventions still in force for legacy files:** use `api.js` helpers with `credentials: 'include'`; pass storage paths through `resolveAssetUrl()`; uploads via `uploadFile(file, folder)`; new endpoints are modules in `server/src/modules/<key>` (see `docs/server/README.md`), never new files under `src/legacy`; new JSON errors use `{ code, message, details?, requestId }` via `AppError` (legacy routes keep `{ message, error? }` until migrated); minimal diffs in files you touch.

**Known debt (tracked in Sprint 0/2 issues):** remaining client ESLint warnings (unused vars / hook deps in legacy JS); a scoped `cookie` override under the unmaintained `csurf` until the session rewrite (`docs/infra/dependencies.md`); inline styles.

## Orientation for a new session

1. Read this file, then `AGENTS.md` (rules), `docs/README.md` (map), and the spec of the tool you are touching in `docs/tools/`. Each spec has its routes, API table, engine prompts, code map and tests.
2. `gh issue view <n>`: check the assignee and milestone, branch from `dev` (or from the previous branch when the issues are stacked, and say so in the PR).
3. Before pushing, run the checks of every service you changed:
   - client: `npx tsc --noEmit`, `npx eslint src/features/<f>`, `npx vitest run`;
   - server: `npx tsc --noEmit`, `npx vitest run`;
   - engine: `ruff format`, `ruff check`, `pytest`, `mypy` on `app/tools/<f>`. In Docker: `docker exec -w /app rl_engine sh -c "ruff check app/tools/<f>; python -m pytest -q app/tools/<f>; mypy app/tools/<f>"`.

   Run the two Node suites one after the other; together they load the machine enough to time tests out.
4. Prove AI features against the local stack (`docker compose up -d --build`, which reads the root `.env`). Never create test accounts or test data in the production MongoDB.

---

## Local run (legacy)

```bash
cd server && npm install && npm run dev      # API on :5002 (needs MONGODB_URI, JWT_SECRET in the root .env)
cd client && npm install && npm run dev      # Vite on :5173
```

Full stack with Docker Compose — `docker compose up -d --build` runs `rl_client`, `rl_server`, `rl_engine`, `rl_postgres`, `rl_redis` with hot reload; MongoDB stays URL-based (`MONGODB_URI` in the root `.env`, no container) and TLS lives on the host nginx, never in compose: `docs/infra/docker.md`. **The repository-root `.env` (from `.env.example`) is the only configuration file** — compose, `npm run dev`, `uvicorn` and Vite all read it; there are no per-service `.env` files.
