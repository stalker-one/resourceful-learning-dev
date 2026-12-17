<!-- Title must follow the commit rule: type(scope): imperative summary (it becomes the squash commit). -->

## Summary
<!-- One or two sentences: what this PR does and why. -->

Closes #

## Changes
-

## How it was tested
<!-- Commands run, test names, manual steps. Say explicitly what was NOT tested. -->
-

## Screenshots / recordings
<!-- Required for any UI change. -->

## Checklist
- [ ] Branch is `feat|fix|chore/<issue#>-<slug>` from `dev`; PR targets `dev`
- [ ] Every commit is a single line `type(scope): summary` with no trailers or attribution
- [ ] Feature is standalone (own module folder, registry entry, feature flag) — or this PR is not a feature
- [ ] Tests added/updated and passing locally
- [ ] Docs updated (`docs/…`, `.env.example` for new variables, API schemas)
- [ ] No secrets, credentials, or `.env` contents in the diff
- [ ] No inline styles; TypeScript for new JS-side code
- [ ] `CI` and `PR policy` are green on the latest commit (reviewer confirms before merging; "no checks reported" = do not merge)
