# Contributing to Resourceful Learning

This document is the **single source of truth for how work happens in this repository**. It applies to every contributor and to every AI coding assistant used by a contributor. If something here conflicts with older habits or with an assistant's defaults, this document wins.

---

## 1. The workflow (issue → branch → PR → CI → merge)

1. **Every change starts from a GitHub issue.** No issue, no branch. Issues are created from the templates in `.github/ISSUE_TEMPLATE/`, labelled, and attached to a sprint milestone.
2. **Branch from `dev`** using the naming rule below; label the issue `status:in-progress`. Never commit directly to `dev` or `master`.
3. **Open a pull request into `dev`** as soon as there is something to review (draft PRs are fine). The PR body must contain `Closes #<issue>` (or `Fixes #` / `Resolves #`). Label the PR `review:pending` and the issue `status:in-review`. Labels and what they mean: `docs/workflow/github-workflow.md` §6.
4. **CI must be green**: `CI` (lint, build and tests for the touched services), `Secret scan` and `PR policy`, plus `Release gate` (dependency audit) on a release into `master` (`docs/infra/ci-cd.md`). **No green, no merge.** A PR merges only when the `CI` and `PR policy` checks are green on its latest commit. "No checks reported" counts as red. This is enforced by GitHub once branch protection is available (GitHub Pro — see #101); until then it is a review rule. Nothing runs after a merge (#1178), so the check on the latest commit is the gate.
5. **One approval** from the other developer, then **squash-merge** (the squash title must itself follow the commit rule).
6. **Releases** are a PR from `dev` → `master` at the end of a sprint, tagged `vX.Y.Z`. `master` is always deployable.

```
master  ──────────────●────────────────●──────   production (tags v1.0.0, v1.1.0 …)
                     ╱                ╱
dev     ──●──●──●──●──●──●──●──●──●──●──────   integration
           ╲    ╱  ╲       ╱
feat/12-x   ●──●    ●──●──●   feature branches (one issue each)
```

### Branch names

| Kind | Pattern | Example |
|------|---------|---------|
| Feature | `feat/<issue#>-<slug>` | `feat/41-worksheet-builder-engine` |
| Bug fix | `fix/<issue#>-<slug>` | `fix/57-refresh-token-rotation` |
| Chore / tooling / docs | `chore/<issue#>-<slug>` | `chore/1-dev-workflow` |
| Hotfix on production | `hotfix/<issue#>-<slug>` (from `master`, merged to both) | `hotfix/99-stripe-webhook` |

Slugs are lowercase, hyphenated, ≤ 5 words. One issue per branch; one branch per issue. **Merged branches are never deleted** (locally or on origin) — they are the record of the work. Day-to-day commands (pull, rebase, conflict checks, undo): `docs/workflow/git-cheatsheet.md`.

---

## 2. Commit messages — one line, nothing else

```
<type>(<scope>): <imperative summary>
```

- **Exactly one line.** No body, no footer, no trailers. Max 72 characters.
- `type` ∈ `feat | fix | chore | docs | refactor | test | ci | perf | style | build | revert`.
- `scope` is the service or feature: `client`, `server`, `engine`, `infra`, `docs`, or a tool name (`worksheets`, `exam-plan`, `test-me`, …).
- Imperative mood, no trailing full stop: `feat(worksheets): add PDF renderer`, `fix(auth): rotate refresh token on reuse`.
- **No tool or assistant attribution of any kind** — no `Co-Authored-By`, no `Signed-off-by`, no `Generated with …`, no session links, no mention of any AI product. The history is a record of the team's work only. This is enforced by `scripts/check-commit-msg.sh` locally (`.githooks/commit-msg`) and by the `commit-policy` CI job on every PR.
- Reference issues in the **PR body**, not in commits.

Enable the local hook once per clone:

```bash
git config core.hooksPath .githooks
```

---

## 3. Pull requests

- Title follows the commit rule (it becomes the squash commit).
- Body uses the template: summary, `Closes #N`, what changed, how it was tested, screenshots for UI, checklist. **No AI-attribution footers** — `pr-policy` fails the PR if it finds any.
- Keep PRs focused: one issue, ideally < 600 changed lines. Split large work into stacked issues.
- Do not mix refactors with behaviour changes.
- Resolve every review thread before merge. Re-request review after pushing changes.

---

## 4. Every feature is standalone

Each product feature/tool is a **self-contained vertical slice** that can be enabled, disabled, or deleted without touching another feature. See `docs/workflow/feature-module-standard.md` for the exact layout. Summary:

| Layer | Location | Registered via |
|-------|----------|----------------|
| Client | `client/src/features/<feature>/` | `client/src/features/registry.ts` |
| Server | `server/src/modules/<feature>/` | `server/src/modules/index.ts` |
| Engine | `engine/app/tools/<feature>/` | `engine/app/tools/registry.py` |

Rules: features import only from `core/` / `shared/` and their own folder — never from another feature. Cross-feature needs go through core services or events. Each feature ships its own tests, its own docs page under `docs/tools/`, and a feature flag.

---

## 5. Code standards

- **TypeScript** for all new client and server code (`.ts`/`.tsx`). Legacy `.jsx`/`.js` is migrated opportunistically when a file is substantially changed, never in drive-by refactors.
- **Python 3.12+**, type-hinted, `ruff` + `mypy --strict` clean, Pydantic models at every boundary.
- **Styling**: Tailwind utilities + CSS Modules (`*.module.css`) for component-specific styles. **No inline `style={{}}`** except for truly dynamic values (e.g. computed widths). Design tokens live in `client/src/styles/tokens.css` and `tailwind.config.*`.
- **Validation at the edge**: `zod` schemas for every Express request; Pydantic for every engine request/response.
- **Secrets never enter git.** `.env*` files are ignored; `*.env.example` documents variable names only. Hardcoded credentials, keys, or seed passwords in code are a blocking review finding.
- **Logging**: structured (`pino` on the server, `structlog`/stdlib JSON on the engine). No `console.log` in committed server code.
- **Tests accompany features**: Vitest + React Testing Library (client), Vitest + supertest (server), pytest (engine), Playwright (end-to-end). A PR that adds behaviour without tests needs an explicit reviewer waiver in the PR body.

---

## 6. Definition of done

A task is done when all of the following hold (see `docs/workflow/definition-of-done.md` for the checklist form):

1. Acceptance criteria in the issue are met and demonstrated (screenshots / test output in the PR).
2. Code follows §4 and §5; no new lint warnings; types check.
3. Tests added or updated and passing in CI.
4. Docs updated: the feature's page under `docs/`, `.env.example` for new variables, OpenAPI/schemas if the API changed.
5. Feature flag and rollback path exist for user-facing changes.
6. PR merged with `Closes #N`; the issue closes automatically.

---

## 7. Sprints and planning

- Sprints are **GitHub Milestones** (`Sprint N — …`) with a due date; the board is the repository **Project**. Issues carry `type:*`, `area:*`, priority (`P0`–`P3`) and, for tools, `tool:*` labels.
- Roadmap and sprint contents: `docs/roadmap/sprints.md`.
- **Ownership:** only the assignee works on an issue; work your earliest open sprint first; the other developer's issues are off-limits; unassigned issues are assigned in conversation, never self-assigned. Enforced by `PR policy`. Details: `docs/workflow/ownership-and-sprints.md`.
- Architecture decisions are recorded as ADRs in `docs/architecture/decisions/`. A decision that changes the architecture needs a new ADR in the same PR.

---

## 8. Local setup

See `README.md` (quick start) and `docs/infra/docker.md` (full stack with Docker Compose). Never point a local environment at production databases or keys.
