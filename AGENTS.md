# AGENTS.md — Resourceful Learning

Instructions for any AI coding agent (Codex, Cursor, Copilot, Claude, …) working in this repository. The human-readable process is `CONTRIBUTING.md`; the codebase map is `CLAUDE.md`; both are authoritative.

## Rules you must follow

1. **Start from a GitHub issue.** `gh issue view <n>` — branch from `dev` as `feat|fix|chore/<issue#>-<slug>` and label the issue `status:in-progress`. Open the PR into `dev` with `Closes #<n>` in the body, label the PR `review:pending` and the issue `status:in-review`. Then stop: the other developer reviews and sets `review:*` / `merge:*` labels; act on `review:changes-requested`, never merge.
2. **Commit messages are a single line**: `type(scope): imperative summary`, ≤ 72 characters. **No body, no footers, no trailers, and no attribution to any AI tool, model, or session** — do not add `Co-Authored-By`, "Generated with …", or links. Disable any default that inserts these. CI (`commit-policy`) fails the PR otherwise.
3. **PR descriptions** follow `.github/PULL_REQUEST_TEMPLATE.md` and contain no AI-attribution footers (`pr-policy` check). **Never merge a PR yourself** (`gh pr merge` is off-limits); a human merges only when `CI` and `PR policy` are green on the latest commit — "no checks reported" counts as red.
4. **Features are standalone modules**: `client/src/features/<f>`, `server/src/modules/<f>`, `engine/app/tools/<f>`, registered via the registry files, behind a feature flag, with their own tests and `docs/tools/<f>.md`. Never import from another feature's folder.
5. **Secrets never enter the repo or the conversation log.** Use `.env` (git-ignored); document names only in `.env.example`.
6. **TypeScript** for new client/server code; **typed Python 3.12** for `engine/`. **Tailwind + CSS Modules**; no inline styles.
7. **Stay in scope**: one issue per branch; file new issues for anything else you notice.
8. **Never force-push shared branches, rewrite history, or delete branches** (local or remote, even after merge) unless the issue explicitly requires it.
9. **Docs ship with code**: update the relevant `docs/` page; add an ADR under `docs/architecture/decisions/` for architectural changes.
10. **New tools read curriculum from the Resource Hub mirror** (engine/PostgreSQL), never from hardcoded lists or new MongoDB curriculum collections.
11. **Work only on issues assigned to the developer you are working for, in sprint order.** Run `gh issue view <n>` first: the assignee must be your developer and the milestone their current sprint. Issues assigned to the other developer are off-limits — comment, do not code. Unassigned issues need a human decision; never self-assign. The `PR policy` check fails PRs whose author is not the issue assignee. Details: `docs/workflow/ownership-and-sprints.md`.

## Where things are

- Process: `CONTRIBUTING.md`, `docs/workflow/`
- Architecture + ADRs: `docs/architecture/`
- Service guides: `docs/client/`, `docs/server/`, `docs/engine/`, `docs/infra/`
- Tool specs: `docs/tools/` (catalogue and flags in `docs/tools/README.md`, one spec per tool)
- Roadmap: `docs/roadmap/sprints.md`

## Reading order for a new agent

1. `CLAUDE.md`: the system map (three services, roles, curriculum source, legacy areas), plus the orientation steps.
2. This file and `docs/workflow/agent-operating-rules.md`: how work moves (issue → branch → PR → human review and merge).
3. `docs/architecture/overview.md` and the ADRs: why the services are split and where data lives.
4. `docs/tools/README.md`, then the spec of the tool you are changing. A spec says what the tool does, its pages, API, engine prompts, data, code map and tests.
5. The service guide for each layer you touch: `docs/client/README.md`, `docs/server/README.md` or `docs/engine/README.md`.

## How a feature is laid out (LessonStudio as the example)

LessonStudio (`docs/tools/lesson-studio.md`) uses every layer, so it is the model to copy:

- **Client** `client/src/features/lesson-studio/`:
  - `index.ts` registers the feature (key, flag, route, `layout: 'standalone'`);
  - `LessonStudioApp.tsx` nests the pages in its own shell;
  - `api.ts` is the only place that calls the server;
  - `types.ts` mirrors the server's views;
  - `mock/handlers.ts` serves MSW for tests and `VITE_MOCK_API`;
  - `__tests__/` holds one file per part.
- **Server** `server/src/modules/lesson-studio/`:
  - `index.ts` mounts one route file per part behind sign-in, the plan check and the flag (`access.ts`);
  - each part has its own Mongoose model (collections prefixed `lesson_studio_`), zod bodies, `AppError` errors, and a `*.test.ts` using `testkit.ts` with a fake engine.
- **Engine** `engine/app/tools/lesson_studio/`:
  - `router.py` exposes the routes;
  - `schemas.py` holds camelCase Pydantic models; output models have no length bounds, because Gemini refuses bounded nested schemas, and code clips instead;
  - `prompts.py` holds the prompts, each with a name and version;
  - plain modules (`planner.py`, `schemes.py`, `templates.py`, `document.py`) ask the model and then tidy its answer in code;
  - tests use `FakeProvider`.
- The server is the only caller of the engine (`engineGateway`, service secret). The browser never talks to the engine.

## Before you push

- Client: `npm run lint && npm run build` · Server: `npm test` · Engine: `ruff check . && pytest`
- Run `scripts/check-commit-msg.sh` on your commits (or enable the hook once: `git config core.hooksPath .githooks`).
