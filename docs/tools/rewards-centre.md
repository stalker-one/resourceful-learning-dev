# Rewards Centre (`rewards-centre`)

Student rewards for lifetime XP milestones. `/rewards` opens with an XP summary (level name, bar toward the next level, XP until the next milestone) and illustrated unlocked / locked cards. The product image is the functional reference, not a page to clone elsewhere.

## Client (`client/src/features/rewards-centre`)

| Route | Who | Page |
|-------|-----|------|
| `/rewards` | student | Rewards Centre: total XP, featured 2,000 XP 30% Smart Tuition reward, unlocked/locked cards, history, claim confirmation |
| `/admin/rewards` | admin | Create/edit/enable/disable rewards, XP, discount %, expiry, daily limit, stackable flag, audit log, example unlock JSON |

- Registered behind the `rewards-centre` flag. Not a Tools & Games card.
- Students reach it from the account menu and a profile shortcut. Learner routes are student-only
  (`requireRole('student')`); parents, teachers and school admins are redirected to their hub.
- Catalogue defaults live in `catalogue.ts` (client) and seed Mongo via `server/src/modules/rewards-centre`.
  Live values come from `GET /api/rewards` / `GET /api/admin/rewards` when the flag is on (default on;
  stays on if omitted from a `FEATURES_ENABLED` allowlist — #438).
- The client never deducts XP and never invents a checkout code. `POST /api/rewards/:id/claim` returns a **grant** (profile asset key and/or discount code).
- After a successful claim, the server stores grants on the user (`User.rewardGrants`) and the client merges them into `studentProfile` (banner, theme, trophies, saved codes).

## Default milestones

| XP | Reward |
|----|--------|
| 250 | New Explorer (first Skills Quest topic) |
| 500 | Exclusive Profile Banner |
| 1,000 | Quiz Champion Profile Item (100% on five quizzes) |
| 2,000 | 30% Smart Tuition discount (featured) |
| 3,000 | Exclusive Profile Theme |
| 5,000 | 50% Smart Tuition discount |
| 10,000 | One free Smart Tuition session |

Types: `tuition_discount`, `free_prize`, `profile_item`, `profile_theme`, `digital`, `gift_card`, `free_session`.

## Rules

- Unlock when verified lifetime XP (and any extra eligibility) is met.
- Claiming does **not** spend XP.
- Discount codes are unique, single-use, expiry configurable, not stackable unless `eligibility.stackable`.
- Extra conditions (guardian approval, eligible services, account age) are server-checked.
- Duplicate claims and race conditions are rejected on the server.

## HTTP contract (`server/src/modules/rewards-centre`)

Errors: `{ code, message, details?, requestId }` with `REWARDS_` prefix.

```
GET  /api/rewards
POST /api/rewards/:id/claim
GET  /api/admin/rewards
PUT  /api/admin/rewards/:id
```

Claim must be atomic: lock student + reward, re-read verified XP, enforce catalogue eligibility (first topic, champion quizzes, account age), reject if below threshold or already claimed, insert claim + grant payload + unique code when applicable, append `User.rewardGrants`, write audit, return `{ claim, grant, reward, totalXp }`. Do not trust the client XP value.

`GET /api/rewards` includes `grants[]` so the client can sync profile cosmetics on load.

### Example unlock audit payload

```json
{
  "studentId": "usr_mock_student",
  "activityType": "skill_quest.topic_completed",
  "activityId": "topic_fractions_intro",
  "xpAwarded": 85,
  "totalXp": 2000,
  "milestoneId": "xp-2000",
  "rewardId": "tuition-30",
  "unlockedAt": "2026-10-15T11:00:00.000Z"
}
```

Backend pipeline after a completed activity: validate activity → reject duplicates / farming → award XP → recompute total → check milestones → unlock → notify → audit.
