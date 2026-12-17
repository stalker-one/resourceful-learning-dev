# Mistake Bank

*Every mistake becomes practice.* Feature key: `mistake-bank`. Phase 3 (Sprint 6).

## Behaviour
- Every incorrect answer from Skill Quest quizzes, Test Me in 5, Daily Challenge, marked worksheets and (later) Quiz Battle is captured automatically via the `attempt.recorded` event → `mistake_bank_items { userId, question (contract), source, topicRef, wrongAnswer, createdAt, box, nextReviewAt, history[] }`.
- **Practise My Mistakes**: a 5–10 question session built from due items (spaced repetition — Leitner boxes: correct → next box with longer interval; wrong → box 1). Items graduate out after N consecutive correct answers; "remove" is manual too.
- Variants: the engine can generate a **sibling question** (same skill, different numbers/context) so the learner does not memorise the answer (`POST /tools/mistake-bank/variant`).
- Views: bank by subject/topic with counts, "due today", progress over time; parents/teachers see counts per topic (not the raw wrong answers unless permitted).

## Endpoints
`GET /api/mistake-bank`, `GET /api/mistake-bank/due`, `POST /api/mistake-bank/sessions`, `POST /api/mistake-bank/sessions/:id/answers`, `DELETE /api/mistake-bank/items/:id`.

## Acceptance
Capture works from all sources without those features knowing about the bank; sessions respect spacing; variants validated like any generated question; UI shows why an item is due and when it graduates.
