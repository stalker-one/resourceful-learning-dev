# Ownership and sprint discipline

Two developers work in parallel tracks, each with an AI agent. These rules keep the tracks from colliding. They bind humans and agents equally and are enforced by the `PR policy` check.

## 1. Who works on what

- **The assignee owns the issue.** Only the assignee (or their agent) may branch, commit, or open a PR for it.
- **Issue assigned to the other developer → do not touch.** If you need something from it, comment on the issue or open a new issue that depends on it. Never "just fix it quickly" in your own PR.
- **Unassigned issue → ask first.** Comment "picking this up?" and wait for the reply, or assign it in a planning conversation. Agents must never self-assign.
- **Shared code (`core/`, `ui/`, `docs/`)** is owned by whoever's issue requires the change. If both need the same change, one issue is created for it and assigned; the other waits or depends on it.

Default split (can be changed per issue by the product lead):

| Track | Owner | Typical areas |
|-------|-------|---------------|
| **Client** | @haseeb-io670 | everything under `client/`: design system, app shell, every tool UI, restyles, client wiring of every feature to the real API, client tests |
| **Server + engine + infra** | @Aliyan-12 | everything under `server/` (core, auth/RBAC/schools, every tool's server module, tests, OpenAPI, performance), everything under `engine/` (AI content engine, generation pipeline, every tool's engine module, hub sync, RAG, PDF rendering), `docker*`, `.github/`, e2e/infra/security tooling |

Rule of thumb: **the split is by directory — `client/` is Haseeb's, `server/` and `engine/` are Aliyan's.** The two never edit the same files. Shared contract types live in `server/src/types` (owned by Aliyan) and are consumed by the client via `@contracts/*`; a client issue that needs a type change comments on the server issue rather than editing `server/`. `docs/` is shared: each side edits the pages for its own layer.

**Cross-layer issues are split before work starts.** A tool or feature that needs more than one layer is never assigned to one developer. It is split into up to three child issues — an engine child (`area:engine`, @Aliyan-12), a server child (`area:server`, @Aliyan-12) and a client child (`area:client`, @haseeb-io670) — with the same milestone and priority. The original issue becomes an unassigned tracker (`type:epic`) whose body is a "## Children" checklist; it is closed when all children are. Examples: #63 → #104 / #124 / #105, #66 → #133 / #134, #84 → #120 / #132 / #121.

The merge order is fixed: engine child (defines the contract in `docs/tools/<tool>.md`) → server child (exports zod schemas/types) → client child (builds against those types; mocks with MSW until then). Each child's "Depends on" list names the previous one for this reason.

## 2. Sprint order

- Work the **earliest open sprint** (milestone) that still has issues assigned to you. Do not start a later-sprint issue while you have open issues in an earlier sprint, unless they are blocked (label `blocked` + comment saying by what).
- Within a sprint, take **P0 → P1 → P2 → P3**, and respect the "Depends on" list in the issue body: a dependency that is not merged means the issue is not ready.
- Sprints for the two tracks overlap on purpose. Each developer follows their own track's order; the joint sprints (0, 4, 8, 9, 10) are worked together. Side by side:

| @haseeb-io670 (client) | @Aliyan-12 (server + engine + infra) | Merge line |
|------------------------|--------------------------------------|------------|
| Sprint 1 — UI: #11–#26 (design system, app shell, tool UIs on mocks, restyles) | **#27 server restructure first**, then Sprint 3 engine core: #40–#51, then Sprint 2 backend: #28–#39 | independent: `client/` ∥ `server/` + `engine/` |
| Sprint 4 client wiring — #55, #58, #61 | Sprint 4 engine + server — #52, #53, #56, #59 (engine), #54, #57, #60 (server); then #62 smoke suite | client issue merges after its server issue, against exported types |
| Sprint 5–7 client — #105, #107, #109, #111, #113, #115, #117, #119, #134 | Sprint 5–7 engine — #104, #106, #108, #110, #112, #114, #116, #118; server — #124–#131, #133 | engine → server → client per tool |
| Sprint 8 — client-side fixes; Sprint 9 — #78 e2e per role, #80 bug bash (joint) | Sprint 8 — #72, #73, #74, #75; Sprint 9 — #77, #79; Sprint 10 — #81, #82, #103 | #83 cutover joint; release PR `dev → master` joint |
| Sprint 11 — AI Tutor client #121 | Sprint 11 — AI Tutor engine #120, server #132 | engine → server → client |

Blocked-by-design issues carry the `blocked` label with a comment naming the blocker (e.g. #33/#34/#38/#39 → #27; #35 → #27 + #40); the sprint-order warning ignores them, and the label is removed when the blocker merges.

- Moving an issue to another sprint, or re-assigning it, is a planning decision made in conversation — not by an agent.

## 3. Before starting any issue (checklist for humans and agents)

1. `gh issue view <n>` — confirm **you are the assignee** and the milestone is your current sprint.
2. Confirm every "Depends on #…" is closed (or accept that you are building on an open PR and say so in your PR).
3. Move the board card to *In progress*; one issue in progress per person at a time is the norm.
4. Branch `feat|fix|chore/<n>-<slug>` from `origin/dev`.

If any check fails → stop, comment on the issue, ask.

## 4. Hand-offs between tracks

- Contracts first: the server-side owner and the engine owner agree on the JSON contract in `docs/tools/<tool>.md` before either implements. Changes to a contract are a PR to the doc, reviewed by the other owner.
- When your work unblocks the other track, comment on their issue with the PR number and what is now available.
- Review is the other developer's job: a PR is reviewed by the developer who does **not** own it (CODEOWNERS requests this automatically).

## 5. Enforcement

- `PR policy` fails when the PR author is not an assignee of the issue in `Closes #n` (bots and release PRs excepted).
- `PR policy` warns when the linked issue's milestone is not the author's earliest open sprint.
- CODEOWNERS routes reviews to the other track.
