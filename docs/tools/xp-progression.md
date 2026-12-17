# XP progression, profile, trophies and leaderboards

The product rules image is a **spec**, not a screen to clone. Students see these rules on the existing `/profile` and `/leaderboard` pages while they learn. There is no standalone explainer page.

## Levels

Levels use **lifetime XP** and never reset. Every **500 XP** unlocks the next level.

| Level | Lifetime XP |
|-------|-------------|
| 1 | 0–499 |
| 2 | 500–999 |
| 3 | 1,000–1,499 |
| 4 | 1,500–1,999 |
| 5 | 2,000–2,499 |

Shared helper: `client/src/core/xp/levels.ts` (`XP_PER_LEVEL = 500`). Navbar, Skill Quest and profile all read from it.

## Profile

The student profile shows avatar, name, current level, lifetime XP, progress to the next level, daily streak, My Year weekly rank, unlocked trophy count, next reward (2,000 XP example) and a weekly XP goal.

## Weekly goal

Example target: **300 XP** this UK week. Hitting it awards **+50 XP** **once** for that week. The week starts **Monday 00:00 Europe/London**. The client never adds the bonus to the displayed total. It only records a local “already noted this week” flag so the UI cannot offer a repeat claim. The server must apply the bonus on a verified week total.

## Trophies

Showroom on `/profile` (earned / locked + requirement):

| Trophy | Unlock |
|--------|--------|
| New Explorer | Complete the first Skills Quest topic |
| Quiz Champion | Score 100% on five quizzes |
| Unit Master | Pass the first unit test |
| Streak Star | 14-day learning streak |
| XP Legend | 5,000 lifetime XP |

## Leaderboards

`/leaderboard` (**Student Leaderboards**, #544) has four categories: **Friends**, **My Class**,
**My Year**, **All Students**. Rankings use lifetime Skill Quest XP.

- Friends is mutual approved friends only.
- My Class is students who share a teacher link. My Year is the same year group.
- Rows show display name, avatar, rank and XP only.
- Independent toggles hide a student from All Students, My Year and My Class. Friends has no toggle.
- Parents and teachers may view authorised children or classes; they do not compete.

## Server contract (Aliyan)

Do not trust the browser. Award XP only on verified completion endpoints. Persist weekly totals, Monday UK reset, the +50 weekly bonus (once per week), trophy unlocks, next-reward grants and leaderboard opt-out. Reject duplicate awards for the same activity, week or reward.

Suggested fields on `GET /api/skillquest/summary` and `GET /api/skillquest/leaderboard`:

- `totalPoints`, `pointsWeek`, `level` (or derive from 500)
- `trophies[]` with id + unlocked
- `weeklyGoal: { earned, target, bonusAwarded }`
- `leaderboardOptOut`
- rows: `userId`, `name`, `avatar`, `yearGroup`, `pointsWeek`, `pointsAllTime`

## Client rule

`client/src/core/xp` is display + derivation only. No public `POST /api/xp/award`. Completing a topic or quiz already hits the existing Skill Quest APIs; those responses are the source of XP.
