# Commit and PR rules

## Commit messages

Exactly one line:

```
<type>(<scope>): <imperative summary>
```

| Rule | Detail |
|------|--------|
| One line | No body, no blank line, no footer, no trailer of any kind. |
| Length | ≤ 72 characters. |
| `type` | `feat` `fix` `chore` `docs` `refactor` `test` `ci` `perf` `style` `build` `revert` |
| `scope` | `client` `server` `engine` `infra` `docs`, or a feature key (`worksheets`, `exam-plan`, `test-me`, `auth`, `rbac`, …). Optional but expected. |
| Summary | Imperative mood ("add", not "added"/"adds"), lowercase start, no trailing full stop. |
| Attribution | **None.** No `Co-Authored-By`, `Signed-off-by`, "Generated with …", assistant names, or session links. |
| Issue refs | Not in commits — in the PR body (`Closes #N`). |

Good:

```
feat(worksheets): add PDF renderer with answer sheet
fix(auth): rotate refresh token on reuse detection
chore(infra): add pgvector service to compose
docs(engine): describe generate-validate-repair loop
```

Bad:

```
Added PDF renderer.                       # no type/scope, past tense, full stop
feat: stuff                               # meaningless summary
feat(worksheets): add renderer            # + a second line / trailer → rejected
```

Enforcement: `scripts/check-commit-msg.sh` (local hook via `.githooks/commit-msg`, and the `commit-policy` CI job on every PR). Fix a rejected commit with `git commit --amend` (last commit) or an interactive rebase on your own unmerged branch.

## Pull requests

- **Title** = the future squash commit → same rule as above.
- **Body** = the template (`.github/PULL_REQUEST_TEMPLATE.md`): summary, `Closes #N`, changes, how tested, screenshots for UI, checklist. No attribution footers.
- **Target** `dev` (only `release:` PRs from `dev` and `hotfix/*` branches target `master`).
- **Size**: aim for < 600 changed lines; split otherwise.
- **Reviews**: one approval from the other developer; all threads resolved; CI green.
- **Merge**: squash (feature PRs) · merge commit (release PRs).

Enforcement: the `PR policy` workflow validates title, issue link, target branch and attribution on every PR event.
