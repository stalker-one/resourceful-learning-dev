# CI/CD

## Two gates, few checks (#839, #1178)

A pull request into `dev` answers the questions a developer must not get wrong. A pull request into
`master` answers those **and** the ones that only matter because we are about to ship.

**Actions is billed by the minute, each job rounded up**, so #1178 cut the checks to the fewest
that still answer those questions: **three on a PR into `dev`, four on a release**. Nothing runs on
a push to `dev` or `master` after a merge, because the merged commit is the one its PR already
checked. The names branch protection requires (`CI`, `PR policy`, `Release gate`) are unchanged.

### On every pull request — `.github/workflows/ci.yml` + `pr-policy.yml`

| Check | What | Blocking |
|-----|------|----------|
| `CI` | One job. It works out which of `client/`, `server/` and `engine/` the PR changes and checks only those: **client** `npm ci`, `npm run lint`, `npm run build` (which is `tsc --noEmit` and `vite build`), then Vitest: `npx vitest run` on a PR into `dev`, `npm test` (with the coverage floor) on a release; **server** `npm ci`, `npm run lint`, `npm run build` (`tsc`), `npm test` with supertest against an in-memory MongoDB, its binary cached between runs; **engine** `pip install -e ".[dev]"`, `ruff check`, `pytest -m "not live and not db"`. Not `mypy` yet: strict mode has a backlog of errors on `dev` (#1180). A release into `master`, or a PR that changes `.github/workflows/`, checks all three. | yes |
| `Secret scan` | gitleaks over the working tree, plus the commits the PR adds | yes |
| `PR policy` | the PR title (conventional, ≤ 72 chars), **every non-merge commit** via `scripts/check-commit-msg.sh`, the presence of `Closes #N`, the absence of AI-attribution text, that the **author is an assignee of the linked issue** (warning when an earlier sprint still has their open issues), and that only `dev` or `hotfix/*` may target `master` | yes |

The engine's database tests need PostgreSQL with pgvector and its PDF tests need Pango; both skip
themselves in `CI`, and `live` tests call real services, so they are not run there. Run them
locally (`docs/engine/README.md`).

**Why it is quick (#1178).** On the last runs, the client's tests were about 350 of CI's ~480
seconds. Three things cut that: Vitest runs in worker threads (`pool: 'threads'` in
`client/vitest.config.ts`; 307s to 208s locally, every test still isolated), coverage runs only on
a release, and the type check is not run twice (`npm run build` already does it). The server keeps
the MongoDB binary in the Actions cache instead of downloading it each time, because `npm ci`
deletes the copy under `node_modules`.

### On a release — `.github/workflows/release-ci.yml`

Runs only on a PR into `master` (a release from `dev`, or a `hotfix/*`), next to the three above.

| Check | What | Blocking |
|-----|------|----------|
| `Release gate` | `npm audit --audit-level=high` in both workspaces and `pip-audit` in the engine, with no path filtering — a release carries whatever accumulated on `dev`. Keeping this at zero: `docs/infra/dependencies.md` | yes |

**Why the audit waits for the release.** `npm audit` blocked every feature branch on a dependency
backlog that Dependabot is already watching continuously, opening a PR per advisory: refusing to
*ship* with a known high is the useful rule, refusing to let anyone work is not.

### What #1178 took out

| Removed | Why |
|---|---|
| `Detect changed services`, `Client (…)`, `Server (…)` and the `CI` aggregate | Four runners for what one job does: `CI` now finds the changed services itself and runs them in turn. |
| The `Release gate` aggregate | A second runner in front of the one audit job, which now carries the name itself. |
| Every run on a push to `dev` or `master` | Re-checked the commit its PR had just checked, doubling the bill for every merge. |
| `Post-merge guard` | Only ran on those pushes. It opened a P0 `ci-broken` issue when a red merge reached `dev` or `master`; without push runs, a red merge is caught at review instead (**no green, no merge**). |

### What was taken out, and what is owed (#882)

The first release into `master` was the first time the production gate had ever run, and it found
two checks that could not go green on `dev` either. Both were removed rather than left red.

| Removed | Why it was failing | What we lost |
|---|---|---|
| `Engine (ruff, mypy, pytest)` — **back in `CI` since #1178** | **7 of 708 tests fail on `dev`**, and had for weeks — the job only runs when `engine/**` changes, so nothing reported while Actions was down. Two are plainly stale expectations: `assert 15 == 12` after three blocks were added to the palette, and a tools list that never learned about `skill-quest-quiz`. | The engine — the service behind every worksheet and quiz — now has **no automated checks at all**. `ruff` and `ruff format` were passing when it was removed. |
| `Lighthouse CI` | Performance **0.84** against an 0.85 floor on `/tools`, `/worksheets/new` and `/exam-plan`. Three runs, the same score each time, so not noise: #842 has the cause, 16.5 MB of hero preloads that every route pays for. | No performance or accessibility floor on a release. |

Both want putting back once the underlying work is done. Restoring either is a revert of the job
block in `ci.yml` or `release-ci.yml`; nothing else was changed to accommodate their absence.

### Two things the organisation move changed (#832)

**gitleaks runs as a binary, not as the action.** `gitleaks/gitleaks-action@v2` is free for
personal accounts and licensed per seat for organisations. The moment this repository moved into
`imedia5-com` it began failing every pull request with `missing gitleaks license`. The scanner
itself is MIT and unrestricted, so `secrets-scan` downloads the pinned release
(`GITLEAKS_VERSION` + `GITLEAKS_SHA256` in the job's `env`, checked with `sha256sum` before it
runs) and calls it directly. To upgrade, change both values together — the checksum comes from
`gitleaks_<version>_checksums.txt` on the release.

It scans two things rather than all of history: the working tree (`gitleaks dir`, what we
actually ship) and the commits the branch adds (`gitleaks git --log-opts=base..head`, which
catches a secret added and then removed inside the same branch). Older history is not re-scanned
on every PR — the PR under review cannot change it, and a finding there needs the history purge
(#2), not a red tick on unrelated work.

**`PR policy` skips bot authors' commits.** Dependabot writes its own commit body — a `Bumps [x] from
a to b` paragraph, an `updated-dependencies:` block and a `Signed-off-by: dependabot[bot]`
trailer — and none of that is ours to change. `PR policy` already exempted `*[bot]` authors; the
commit gate now agrees, or no dependency update could ever go green. Commits by humans are still
held to the one-line rule exactly as before.

## Merge gate

**No green, no merge.** A PR into `dev` merges only when `CI` and `PR policy` are green on its latest commit; a PR into `master` needs `Release gate` as well. "No checks reported" counts as red. This is enforced by GitHub once branch protection is available (GitHub Pro — see #101); until then it is a review rule. Nothing runs after a merge (#1178), so the reviewer's check of the latest commit is the gate.

Branch protection (owner-configured, needs a paid plan on this private organisation repo) requires `CI` and `PR policy` on `dev`, and `CI`, `PR policy` and `Release gate` on `master`; JSON in `docs/workflow/branch-protection-{dev,master}.json`; see `docs/workflow/github-workflow.md` §7.

## Validating the workflows without the main repository

**No longer needed.** Actions used to be blocked at the account level (#101, #644: every run came back
`startup_failure`), so the workflows were validated on 2026-09-13 in a private sandbox
(`Aliyan-12/rl-ci-sandbox`) — all nine checks passed on a PR touching `client/` and `server/`.
Moving the repository into the `imedia5-com` organisation on 2026-11-05 lifted that block and runs
now happen here. The sandbox recipe is kept only in case the block ever returns:

```bash
git remote add sandbox https://github.com/Aliyan-12/rl-ci-sandbox.git   # once
git push sandbox <branch>
gh pr create --repo Aliyan-12/rl-ci-sandbox --base dev --head <branch> --title "chore(infra): probe ci" --body "Closes #1"
gh pr checks <n> --repo Aliyan-12/rl-ci-sandbox --watch
```

## Planned additions

- Sprint 1: client coverage threshold; Playwright component smoke.
- Sprint 8: semgrep (blocking), OWASP ZAP baseline against staging.
- Sprint 9: Playwright e2e job against the compose stack (`docker compose up` in the runner), k6 smoke.

## Continuous delivery (Sprint 10, `.github/workflows/release.yml`)

Trigger: tag `v*` on `master` (or manual dispatch with an environment input).

1. Generate release notes from merged PR titles since the previous tag.
2. Deploy: SSH to the VPS (deploy key stored as a repository secret), `git fetch && git checkout <tag>`, `IMAGE_TAG=<version> make prod-up` (images are built on the host — `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`; the engine applies `alembic upgrade head` at start), smoke-check `/api/health` and engine `/ready` through the host nginx, roll back by checking out the previous tag and running `make prod-up` again.
3. Optional later: publish the images to GHCR from CI and switch the VPS to `pull` instead of `build` (blocked on #101 until Actions can run).
4. Staging (Sprint 9) uses the same workflow with `environment: staging` from `dev` merges.

Secrets required in the repository: `GHCR` uses `GITHUB_TOKEN`; `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`; environment `.env` files live on the VPS, not in GitHub.
