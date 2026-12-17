# Git cheatsheet (day to day)

Branch model: `master` (production) ← `dev` (integration) ← `feat|fix|chore/<issue#>-<slug>`. Shared branches (`dev`, `master`) change only through PRs; everything below is for your local copy. **Branches are never deleted** after merge — not locally, not on origin.

## Pull the latest

```bash
git fetch origin                     # fetch everything, change nothing locally
git switch dev
git pull --ff-only origin dev        # fast-forward only; refuses if local dev diverged
```

Always `--ff-only` on `dev`/`master` so you never create stray merge commits on shared branches.

## Start a branch

```bash
git fetch origin
git switch -c feat/17-worksheet-builder-ui origin/dev
```

## Keep your branch up to date (rebase, do not merge dev into it)

```bash
git fetch origin
git rebase origin/dev
git push --force-with-lease          # safe force: fails if someone else pushed to your branch
```

Conflicts during rebase:

```bash
git status                           # lists "both modified" files
# edit each file, remove <<<<<<< ======= >>>>>>> markers, keep the right code
git add <file>
git rebase --continue                # repeat until done
git rebase --abort                   # give up and return to the state before the rebase
```

Rebase before opening the PR and again right before merge.

## Check for conflicts without changing anything

```bash
git fetch origin
git switch dev
git merge --no-commit --no-ff origin/feat/17-worksheet-builder-ui
git status                           # "Unmerged paths" = conflicts
git merge --abort                    # always — leaves dev exactly as it was
```

Or (Git ≥ 2.38) without touching the working tree:

```bash
git merge-tree --write-tree dev origin/feat/17-worksheet-builder-ui   # non-zero exit + paths on conflict
```

## Merge locally (testing branches together, or previewing a release)

```bash
git switch master && git pull --ff-only origin master
git merge --no-ff origin/dev         # real merge commit, like a release PR
# conflicts → fix, git add, git commit   |   or: git merge --abort
```

Do not push `dev`/`master` from your machine; the real merge happens through the PR so CI and review run.

## Review someone's PR locally

```bash
gh pr checkout 85                    # fetches and switches to the PR branch
npm run build                        # test it
git switch dev                       # switch back; keep the PR branch (branches are never deleted)
```

## Fix a commit message that failed the policy

```bash
git commit --amend -m "feat(worksheets): add PDF renderer"   # last commit
git push --force-with-lease
```

Older commits on your own unmerged branch: `git rebase -i origin/dev`, mark them `reword`.

## Undo

| Situation | Command |
|-----------|---------|
| Abort a rebase / merge in progress | `git rebase --abort` / `git merge --abort` |
| Undo a local merge commit not pushed yet | `git reset --hard ORIG_HEAD` |
| Drop the last local commit, keep the changes | `git reset --soft HEAD~1` |
| Throw away changes to one file | `git restore <file>` |
| Recover anything (commits are never lost immediately) | `git reflog` then `git switch -c rescue <sha>` |

## Quick reference

| Want to… | Command |
|----------|---------|
| See what is new on GitHub | `git fetch origin && git log --oneline dev..origin/dev` |
| Update a shared branch | `git pull --ff-only` |
| Update my feature branch | `git rebase origin/dev` → `git push --force-with-lease` |
| Preview conflicts | `git merge --no-commit --no-ff <branch>` → `git merge --abort` |
| Which files differ from dev | `git diff --name-status origin/dev...HEAD` |
| List merged branches (keep them — never delete) | `git branch --merged dev` |
