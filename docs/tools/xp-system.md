# XP Earning System

Rules for awarding XP while students learn. **There is no student page for this.** The navbar / profile XP number is the only surface.

Amounts live in `client/src/core/xp` so every tool uses the same table. The server must apply the same numbers when it verifies completion.

## Status: specified, not yet enforced (#356)

**Nothing below is live.** `XP_AWARDS` in `client/src/core/xp/catalogue.ts` has no reader, and the client awards nothing — the server does.

What actually awards XP today is a different model: a **per-skill status**, in `server/src/legacy/utils/skillPoints.js`.

| Status | XP |
|--------|----|
| `not_started` | 0 |
| `learning` | 10 |
| `stronger` | 20 |
| `champion` | 40 |

A learner's total is the sum of their skill rows (`GET /api/skillquest/summary`). There is no per-activity ledger, no streak award, no quiz bonus and no anti-farming rule in code — those are all this document's proposal.

Implementing the table below is a server change: the ledger in the contract at the foot of this page, plus an award call in each completion endpoint. Until that lands, treat this page as the specification it is, and `skillPoints.js` as the rule that runs.

## Award table

| Key | Activity | XP | When it counts |
|-----|----------|----|----------------|
| `daily-streak` | Daily Learning Streak | +10 | At least one learning activity that calendar day |
| `sq-video` | Skills Quest Video | +10 | Watched ≥ 90% of the topic video |
| `sq-slides` | Skills Quest Slides | +10 | All slides in the topic completed |
| `sq-worksheet` | Skills Quest Worksheet | +20 | Completed worksheet submitted (not generated, not opened) |
| `sq-quiz` | Skills Quest Quiz | +20, +10 bonus | Quiz completed; bonus if score ≥ 80% |
| `topic-complete` | Topic Completion | +25 | Video + slides + worksheet + quiz all done for that topic |
| `unit-test` | Unit Test | +100 | End-of-unit test score ≥ 70% |
| `test-me` | Test Me in 5 | +15 | All questions in that session answered |
| `roulette` | Revision Roulette | +20 | Assigned challenge completed (spinning does not award) |
| `planner` | Revision Planner | +15 | A planned revision session marked complete. The `/profile` planner also shows teacher homework and the weekly study-time target. |

Topic journey total **without** the quiz bonus: 10 + 10 + 20 + 20 + 25 = **85 XP**.

## Rules

- **No duplicate XP.** Same activity + same subject awards once.
- **No farming.** Generating a worksheet, opening a page, or spinning Roulette is not completion.
- **Automatic.** Award in the same request that verifies completion. Students never claim XP.
- **Repeatables.** Daily streak, Test Me, Roulette: only when the attempt is a new eligible set.
- **No penalties.** Incorrect answers, missed days and breaks never reduce the balance.

## HTTP contract (server track)

Awards are side effects of existing completion endpoints. Do not add a public `POST /api/xp/award` or a `/xp` page.

Suggested ledger: `{ userId, key, subjectId?, xp, createdAt }` with a unique index on `(userId, key, subjectId)` for one-shot awards and `(userId, key, day)` for the streak.
