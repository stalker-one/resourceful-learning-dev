# Parent Weekly Brief

*A reason for parents to use RL, not only pay for it.* Feature key: `parent-brief`. Phase 4 (Sprint 7).

## Behaviour
Every Monday 07:00 UK (and on demand), for each linked child: time studied, quests completed, tools used, strengths and weaknesses (Knowledge Health), streak, and **3 recommended actions** (each linking to a tool: e.g. "Ask them to try Test Me on Fractions", "Sit together for a 10-minute Help My Child activity", "Print this worksheet"). Delivered as an email and as a page in the Parent Hub (`/parent/briefs/:id`), with a printable PDF.

## Pipeline
Server job aggregates the learning profile for the week → engine `POST /tools/parent-brief/compose` turns the numbers into short, plain-English text (validated: no invented facts — every sentence must reference provided data; tone guidelines; no comparisons with other children) → server renders email + page, stores `parent_brief_reports`, sends via the mailer.

## Parent Hub basics (same sprint)
Children linking (invite code from the student or created by the parent), child switcher, progress snapshot, briefs archive, notification preferences. Permissions per `docs/architecture/roles-and-permissions.md`.

## Acceptance
Brief generated for every parent with ≥ 1 active child; zero hallucinated figures (validator rejects unreferenced numbers); unsubscribe/preferences respected; email renders in major clients; page and PDF match.
