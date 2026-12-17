# Definition of done

Copy the relevant checklist into the PR when useful. A PR is mergeable only when every applicable line holds.

## Any change

- [ ] Linked issue's acceptance criteria are met and demonstrated in the PR (test output, screenshots, or a short recording).
- [ ] Branch, commits and PR follow [commit-and-pr-rules.md](commit-and-pr-rules.md).
- [ ] CI is green (`CI` and `PR policy` checks).
- [ ] No new lint or type errors; no `console.log` / `print` debugging left behind.
- [ ] No secrets, tokens, connection strings or personal data in the diff or in fixtures.
- [ ] Docs updated in the same PR (`docs/`, `.env.example`, API schema).
- [ ] Reviewed and approved by the other developer.

## Feature or tool

- [ ] Implemented as a standalone module per [feature-module-standard.md](feature-module-standard.md) (own folder, registry entry, feature flag).
- [ ] Input validated at the boundary (`zod` on the server, Pydantic on the engine); errors return the standard error shape.
- [ ] Authorisation enforced server-side (role/permission + ownership), not only hidden in the UI.
- [ ] Unit tests for logic; API tests for endpoints; component tests for UI states (loading, empty, error, success).
- [ ] Accessible UI: keyboard navigable, labelled controls, visible focus, contrast ≥ 4.5:1; works at 360 px width.
- [ ] Observability: structured logs with request id; metrics/counters for engine tools (calls, tokens, latency, failures).
- [ ] Tool spec under `docs/tools/<tool>.md` matches what shipped.

## AI-generated content (engine tools)

- [ ] Output validated against a schema; malformed output triggers the repair loop, never reaches the user raw.
- [ ] Curriculum alignment check passes (key stage, year, subject, unit/topic from the Resource Hub mirror).
- [ ] Deterministic verification where possible (maths answers checked symbolically/numerically; duplicates removed).
- [ ] Token budget respected; cache hit path tested; cost logged per request.
- [ ] Safety: prompt-injection resistant (user text is data, not instructions); no PII in prompts or logs; age-appropriate content constraints applied.

## Security-sensitive change (auth, uploads, payments, admin)

- [ ] Threat considered and noted in the PR (what could go wrong, how it is prevented).
- [ ] Rate limits and audit logging in place.
- [ ] Negative tests: unauthenticated, wrong role, wrong school, tampered ids.

## Release (dev → master)

- [ ] Changelog in the PR body; version tag planned.
- [ ] Migrations reviewed and reversible; backup taken before deploy.
- [ ] Feature flags for unfinished work are off in production.
- [ ] Smoke test checklist run on staging.
