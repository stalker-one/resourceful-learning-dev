# GitHub workflow

The full lifecycle of a change, from idea to production. `CONTRIBUTING.md` is the short authoritative version; this page explains the mechanics.

## 1. Planning: sprints, milestones, issues, board

- **Sprint = GitHub Milestone** named `Sprint N — <theme>` with a due date. The sprint themes and order are in [roadmap/sprints.md](../roadmap/sprints.md).
- **Project board**: the repository Project tracks status (`Backlog → Ready → In progress → In review → Done`). Issues are added to the board when created.
- **Issues** are the unit of work. Every issue has: a `type:*` label, one or more `area:*` labels, a priority (`P0`–`P3`), a milestone, an assignee, and — for product tools — a `tool:*` label. Epics (`type:epic`) are umbrella issues that get broken into concrete issues when their sprint starts.
- **Ownership**: the assignee owns the issue; work sprints in order; see [ownership-and-sprints.md](ownership-and-sprints.md).
- Issue bodies follow the templates: Summary · Why · Scope/tasks · Acceptance criteria · Out of scope · Dependencies · Branch.

Useful commands:

```bash
gh issue list --milestone "Sprint 1 — UI Redesign & Design System" --assignee @me
gh issue view 12 --comments
gh issue create --template feature.yml
```

## 2. Branching

```
master   production; only release PRs (dev → master) and hotfix/* merge here; tagged vX.Y.Z
dev      integration; all feature PRs merge here
feat/…   fix/…   chore/…   hotfix/…   one issue each, named <kind>/<issue#>-<slug>
```

```bash
git fetch origin
git switch -c feat/41-worksheet-builder-engine origin/dev
```

Keep branches short-lived in *activity* (days, not weeks) but **never delete them**: merged feature/fix/chore branches stay on `origin` and locally as the record of the work. Rebase on `dev` when it moves (`git pull --rebase origin dev`) — never merge `dev` into a feature branch.

## 3. Commits

One line: `type(scope): imperative summary`. See [commit-and-pr-rules.md](commit-and-pr-rules.md). Enable the local hook once: `git config core.hooksPath .githooks`.

## 4. Pull requests

1. `gh pr create --base dev --fill` then edit the body using the template; include `Closes #41`.
2. CI runs seven checks: the change detector, per-service lint/build/tests, secret scanning, the single `CI` aggregate, and `PR policy` (title, commit messages, issue link, ownership). Lighthouse and the dependency audit belong to the **release** gate and only run on a PR into `master` (#839) — see `docs/infra/ci-cd.md`.
3. Request review from the other developer (CODEOWNERS does this automatically for owned paths).
4. Address feedback with new commits (no force-push once review has started, unless asked).
5. Confirm both checks are green on the **latest** commit (`gh pr checks <n>`). **No green, no merge.** A PR merges only when the `CI` and `PR policy` checks are green on its latest commit. "No checks reported" counts as red. This is enforced by GitHub once branch protection is available (GitHub Pro — see #101); until then it is a review rule. Nothing runs after a merge (#1178), so the check on the latest commit is the gate.
6. **Squash-merge**. The squash title must follow the commit rule; the description is discarded.
7. The linked issue closes automatically; move the board card to Done if it did not move itself.

## 5. Releases

At the end of a sprint (or when `dev` holds a coherent release):

1. Open a PR `dev → master` titled `release: vX.Y.Z` with the changelog (list of merged PR titles).
2. CI green + approval → **merge commit** (not squash) so `master` keeps history.
3. Tag: `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`. The release workflow (Sprint 10) builds and deploys from the tag.
4. Hotfixes: `hotfix/<issue#>-slug` from `master`, PR to `master`, then a PR `master → dev` to back-port.

## 6. Labels — what is next, at a glance

Every open PR carries exactly one `review:*` label; every issue in an active sprint carries exactly one `status:*` label (plus `blocked` / `needs-owner` when true). Agents set them as part of the workflow; the reviewer updates them after each review.

| Label | On | Set by | Meaning |
|-------|----|--------|---------|
| `status:ready` | issue | planner | can be started now (dependencies merged, sprint active) |
| `status:in-progress` | issue | the assignee's agent, when the branch is created | work underway |
| `status:in-review` | issue | the assignee's agent, when the PR is opened | PR open |
| `blocked` | issue | anyone, with a comment naming the blocker | not ready; ignored by the sprint-order check |
| `needs-owner` | issue | anyone | only the repository owner can do it |
| `review:pending` | PR | the author's agent, when the PR is opened | waiting for the other developer |
| `review:changes-requested` | PR | reviewer | author's turn: address the review, push, re-request review |
| `review:approved` | PR | reviewer | approved; waits for its place in the merge order |
| `merge:next` | PR | reviewer | the one PR to merge now (only one at a time) |
| `merge:blocked` | PR | reviewer | needs a rebase after another PR merges, or depends on another PR |
| `ci:local-pass` / `ci:local-fail` | PR | reviewer | lint + build + test result run locally while Actions is blocked (#101); removed once CI runs on GitHub |

Reading the board: `merge:next` → merge it; `review:changes-requested` → the author works; `review:approved` + `merge:blocked` → waits for the PR ahead of it; `status:ready` → pick up next.
## 7. Required repository settings (owner)

Configured on 2026-09-11 (#4). `gh repo view --json defaultBranchRef` returns `dev`, so `Closes #N` on a PR into `dev` now closes the issue.

### Applied

- Default branch: `dev`.
- Squash merge enabled; default squash title is the PR title (message blank). Merge commits allowed (release PRs `dev` → `master`). Rebase merge disabled.
- **Automatically delete head branches** is OFF — merged branches are kept.
- Dependabot alerts and Dependabot security updates enabled.
- Repository Projects feature enabled.

### Not available yet

The repository moved from a personal account into the `imedia5-com` organisation on 2026-11-05.
That lifted two of the four blockers below and introduced one of its own.

| Setting | Blocker |
|---------|---------|
| Branch protection on `dev` and `master` (require PR, 1 approval, dismiss stale reviews, require `CI` + `PR policy`, require up to date, no force-push, no deletion; linear history on `dev` only) | Still needs a paid plan for a **private** organisation repo; classic protection and rulesets return 403 on Free. |
| Secret scanning and push protection | Still needs GitHub Secret Protection. CI runs gitleaks itself (`secrets-scan`) — as the pinned binary, not `gitleaks/gitleaks-action@v2`, which is licensed for organisations (#832). |
| `@Aliyan-12` **Maintain** (labels/milestones/projects without admin) | ~~`maintain` exists only on organization-owned repos.~~ **Available now** — the role can be granted in the organisation's member settings. |
| Required status checks | ~~Runs end in `startup_failure`.~~ **Unblocked** — Actions runs normally under the organisation; this only waits on branch protection above. |

After upgrading to GitHub Pro, apply protection (linear history on `dev` only):

```bash
# dev: require PR, 1 approval, dismiss stale, CI + PR policy, up to date, no force-push/delete, linear history
gh api -X PUT repos/imedia5-com/resourceful-learning/branches/dev/protection \
  --input docs/workflow/branch-protection-dev.json

# master: same except merge commits allowed (no linear history)
gh api -X PUT repos/imedia5-com/resourceful-learning/branches/master/protection \
  --input docs/workflow/branch-protection-master.json
```

Direct pushes to `dev`/`master` and unapproved PRs stay possible until that succeeds.

### Project board

Create (or open) the repository Project with columns `Backlog → Ready → In progress → In review → Done`, then **Settings → Manage access** and grant both `@haseeb-io670` and `@Aliyan-12` write access. The `gh` token used for #4 did not include the `project` scope, so the board itself was not created via API.
