# Operating rules for AI coding assistants

These rules apply to any AI assistant (Claude Code, Codex, Cursor, Copilot, ...) working in this repository, regardless of which developer runs it. They are restated in `CLAUDE.md`, `AGENTS.md` and `.github/copilot-instructions.md` so that every assistant picks them up automatically. `CONTRIBUTING.md` is the authoritative human version.

## Non-negotiables

1. **Work from an issue.** Before writing code, find or create the GitHub issue (`gh issue list`, `gh issue view N`). Put the issue number in the branch name: `feat|fix|chore/<issue#>-<slug>`, branched from `dev`.
2. **Commits are one line.** `type(scope): imperative summary`, at most 72 characters, no body, no footers, no trailers, **no attribution to any AI tool or session** (no `Co-Authored-By`, no "Generated with", no session URLs). If your default behaviour adds such lines, suppress it for this repository. The `commit-policy` CI job rejects violations.
3. **PRs go into `dev`**, use the template, contain `Closes #N`, and are labelled `review:pending` (issue → `status:in-review`; when you branch → `status:in-progress`). The reviewer owns `review:*` and `merge:*` labels — see `docs/workflow/github-workflow.md` §6. No AI-attribution footers in PR bodies either. **Agents never merge**: do not run `gh pr merge` or click merge; a human merges after `CI` and `PR policy` are green on the latest commit ("no checks reported" is red).
4. **Every feature is standalone.** New product features live in their own module (`client/src/features/<f>`, `server/src/modules/<f>`, `engine/app/tools/<f>`), registered through the registry, behind a feature flag, with their own tests and docs page. Never import across feature folders.
5. **Never commit secrets.** Do not write real keys, URIs or passwords into code, docs, issues or PR descriptions. Use `.env` (ignored) and update the matching `.env.example` with the variable *name* only. Do not echo the contents of `.env` files into chat or logs.
6. **TypeScript for new JS-side code; typed Python for the engine.** Tailwind + CSS Modules; no inline styles.
7. **Do not widen scope.** One issue per branch. If you find unrelated problems, open a new issue instead of fixing them in the current PR.
8. **Do not force-push shared branches, rewrite history, change branch protection, or delete branches** (local or remote, merged or not) unless the issue explicitly says so.
9. **Update docs with code.** A feature change updates its page under `docs/`; an architectural change adds an ADR under `docs/architecture/decisions/`.
10. **Curriculum data for new tools comes from the Resource Hub mirror** (engine, PostgreSQL). Do not add new curriculum tables to MongoDB or hardcode subject/year lists.
11. **Only work on issues assigned to your developer, in sprint order.** Check `assignees` and `milestone` with `gh issue view <n>` before starting. An issue assigned to the other developer is off-limits (comment instead); an unassigned issue needs a human decision; never self-assign. Work the earliest open sprint that still has your issues; respect "Depends on". See `docs/workflow/ownership-and-sprints.md`. The `PR policy` check fails PRs whose author is not the issue assignee.

## Working style

- Read `docs/README.md` first, then the doc for the area you are touching.
- Start every task with `gh issue view <n>`: confirm assignee = your developer, milestone = your current sprint, dependencies merged.
- Prefer small, reviewable PRs; open them early as drafts.
- Run the relevant checks before pushing: client `npm run lint` and `npm run build`; server `npm test`; engine `ruff check .` and `pytest`.
- When a task is blocked by something only the repo owner can do (branch protection, secrets rotation, billing accounts), leave a comment on the issue and label it `needs-owner` rather than working around it.
- Report honestly in the PR: what was tested, what was not.
