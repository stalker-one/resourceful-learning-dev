# Parent Hub (`parent-hub`)

The parent's home page. A parent with several children sees them all on `/parent`, opens one child's
progress, changes a child's settings and signs straight into a child's account.

Two kinds of parent use it differently, and the screens follow that split:

| Child mode | Who | What the parent does | Primary action on the card |
|------------|-----|----------------------|----------------------------|
| `supervised` | Young children (typically KS1–KS2) | Starts each session on a shared device | **Start {name}'s session** |
| `independent` | Older children revising alone | Checks in on progress | **View progress** |

## Client (`client/src/features/parent-hub`)

| Route | Page |
|-------|------|
| `/parent` | Dashboard: greeting plus a quote card (`/images/parent-hub-top-image.jpeg` on the right, not the KS1 books graphic), compact family stats (profiles, week minutes, goals on track), simplified child cards, Add Child card (hidden once the plan's child limit is reached — 1 on Full Access, 3 on Family Access), membership strip (plan / next payment / **Unlock Premium** or manage — also shown on the empty “Add your first child” state), manage drawer (Learning Settings including **Allow friend requests** — #534 / #538 — + Account & Login). A failed refresh keeps the last family list and a slim retry banner — it must not stack the full-page load error on top of the cards. |
| `/parent/subscription` | Parent checkout and billing: choose Family or Full Access (monthly/yearly), continue to Stripe Checkout, or open the Stripe customer portal for invoices and payment methods when already subscribed |
| `/parent/children/:childId` | Child progress (#1071): glance tiles (study time with a % of goal pill, streak, overall progress bar), subjects with bold icon tiles and thick bars, a week strip with a check on each learning day and today highlighted, homework (to do / completed, from the teacher hub), an improvement tip band, recent activity. Styles in `components/ChildProgress.module.css`; every row stacks at phone width. |

- Registered in `features/registry.ts` behind the `parent-hub` flag, `roles: ['parent']`, with **no nav
  item** — parents land on `/parent` after sign-in (`landingFor`), and the hub is not a tool, so it must
  not appear under Tools & Games. The account menu items are **Your children**, **Children's
  leaderboard**, and **Unlock Premium** (`/parent/subscription`). The server catalogue lists
  `parent-hub` as enabled by default (`server/src/modules/parent-hub`). Omitting it from a
  `FEATURES_ENABLED` allowlist no longer turns it off (#436) — it is a role home, not a tool.
- `ParentGuard` sends a signed-out visitor to `/login?next=…` and tells any other role the page is for
  parent accounts. The server must enforce the same: every `/api/parent/*` route is parent-only and
  scoped to the parent's own children. Parent accounts have no XP, streaks or trophies. They may open
  a read-only **Children's leaderboard** for a linked child (#544).
- **Needs a check-in** (`format.ts` `needsAttention`): an independent child who has not been active for
  three days, or who is under 40 % of their weekly goal from Thursday on. Supervised children are never
  flagged — the parent starts their sessions.
- **Family stats** (#1071, `format.ts`): **Active profiles this week** counts children with minutes this
  week or activity in the last seven days (shown as `n / total`). **Children on track**: with a weekly
  goal, minutes are at least 70 % of the goal pro-rated to today (or the goal is met); with no goal,
  active in the last two days. The child card badge uses the same rule.
- Year groups in the add / manage form come from `GET /api/curriculum/key-stages` plus
  `GET /api/curriculum/years?keyStage=` (the Resource Hub mirror), never a hardcoded list.
- **Weekly learning goal** (#422): three age-scaled presets (**Build a Habit**, **Stay Consistent**
  / recommended, **Push Further**) plus **Custom goal** (30-minute stepper, 30 min–20 hours, Apply Goal).
  Hours follow the Recommended Weekly Learning Goals chart (Y1–2 → Y10–11 GCSE; e.g. Year 9 =
  2 / 3 / 5 hours). Same picker on **Add a child** and **Manage child**, so parents can set or edit
  the goal anytime after the account exists. Logic lives in `weeklyGoals.ts`.
  Saving a child (or loading the family list) also mirrors those minutes to
  `rl.study-goal.<childId>` so the student’s Revision Planner can show the same weekly target.
- The app ships no demo children. `GET /api/parent/children` returns the parent's linked students.
  If the route 404s (flag off / module unavailable), the page falls back to this browser
  (`localFamily.ts`, keyed by parent id). Progress stays empty until the child has a real account.
  **Start session** needs `POST /api/parent/children/:id/session` on a server-backed child.
  Tests serve their own family from `features/parent-hub/__tests__/family.ts`.
- **Child accounts (IXL-style)**: young children do **not** need an email. Adding a child takes
  **name + parent-set password**. The server stores an internal `@family.local` address on `User`
  (never shown). Sign-in: parent signs in → picks the child's name → enters that password.
  **Open My Account** (the bright button on the child card, labelled "Open {name}'s account" for screen readers; **View Progress** is the outlined one beside it) prompts for the password (with a show/hide eye). The modal
  keeps focus in the password field while typing — it must not jump to the Close control (#465).
  **Manage child → Account & Login** lets the parent set or reset the password; email is optional for
  older children.
  **⋯ → Manage login access** (`ManageLoginDialog`): parent-account login is always on; turning on
  **Direct Student Login** saves a real email on the child's `User` (`PATCH /children/:id`) and sets the
  password, so the child can sign in at `/login` on their own. Turning it off reverts to the hidden
  `@family.local` address. **Delete child** removes the linked student account. Local fallback mirrors create /
  update / delete / password when the API is unavailable.
- **Compact dashboard (#119)**: "Welcome back, {first name}!", one **Who's learning today?** card
  (Add a child + child cards), then **Your subscription** and an **FAQs** card (in-page modal) side by
  side, so the desktop view fits one screen. Each child card has a **⋯** menu: Edit profile, Set weekly
  study target, Set homework (opens progress), Manage login access, Remove child. The child progress
  page puts At a glance + This week in one row, then Subjects / Homework / Revision plan in three
  columns with short empty states.
- **Child slots**: Full Access (£10.99) and One Subject include **one** child. Family Access
  includes up to **3** (`FAMILY_SLOTS`). The membership strip shows `n of 1` or `n of 3`. A parent
  already at one child on the £10.99 plan sees an upgrade link instead of another Add child card.
  The API refuses a second child with `PARENT_CHILD_LIMIT` unless the effective plan is
  `family-access`.
- **Tester Family Access**: complimentary emails (built-in `saira19786@hotmail.com` plus
  `COMPLIMENTARY_ACCESS_EMAILS`) get Family Access without Stripe. Linked children
  (`familyOwnerId`) inherit it. Ops can also persist flags with
  `cd server && node scripts/grantFamilyAccess.js <parent-email>`.
- **Tablet layout**: child cards and the header quote image use fixed or content heights, never
  `height: 100%` / `min-height: 100%` inside the grid. Older iPad Safari resolves those against the
  wrong box, which pushed the card buttons under the membership strip and drew the picture over the
  cards.

## HTTP contract (server module to implement)

Types are in `client/src/features/parent-hub/types.ts` until the server module exports them from
`server/src/types`. Errors use the standard body `{ code, message, details?, requestId }`; codes are
prefixed `PARENT_HUB_`.

| Method & path | Body | Response |
|---------------|------|----------|
| `GET /api/parent/children` | — | `{ children: ChildSummary[] }` |
| `POST /api/parent/children` | `NewChildInput` (`name`, **`password`**, `yearGroup`, `mode`, `weeklyGoalMinutes`) | `201 NewChildResponse` (`ChildSummary` + `temporaryPassword` echo of the password set) |
| `GET /api/parent/children/:id` | — | `ChildDetail` (`404 PARENT_HUB_CHILD_NOT_FOUND` if not this parent's child) |
| `PATCH /api/parent/children/:id` | `ChildSettingsInput` (any of `name`, `yearGroup`, `mode`, `weeklyGoalMinutes`, `username`, optional `email`, `allowFriendRequests`) | `ChildSummary` |
| `DELETE /api/parent/children/:id` | — | `204` (unlinks and deletes the child user) |
| `POST /api/parent/children/:id/password` | optional `{ password }` | `{ temporaryPassword }` (parent-set or generated; shown once) |
| `POST /api/parent/children/:id/session` | `{ password }` | `{ redirectTo, yearGroup, keyStage }`, with the child's session cookies set (`401 PARENT_HUB_BAD_PASSWORD` if wrong). Also sets httpOnly `rl_parent_return`. `redirectTo` is `/skill-quest`. The client stores that year and opens Skill Quest for it (Year 5 → Year 5 board). |
| `POST /api/parent/session/return` | — (child session + `rl_parent_return`) | `{ redirectTo: "/parent" }` with parent session cookies; clears the return cookie (`401 PARENT_HUB_RETURN_UNAVAILABLE` if missing/expired/mismatched). |

```json
{
  "id": "child_leo", "name": "Leo Khan", "avatarUrl": null,
  "username": "leo.khan", "email": null,
  "yearGroup": "Year 10", "keyStage": "KS4", "mode": "independent",
  "lastActiveAt": "2026-10-08T17:20:00Z", "streakDays": 0, "xp": 2140,
  "weekMinutes": 30, "weeklyGoalMinutes": 240, "overallProgressPct": 58,
  "focusAreas": ["Quadratic equations", "Cell division"]
}
```

`ChildDetail` adds `subjects: [{ subject, progressPct, topicsCompleted, topicsTotal, trend: up|flat|down }]`,
`week: [{ date: "YYYY-MM-DD", minutes }]` (seven days, Monday first) and
`recent: [{ id, kind: topic|quiz|test-me|worksheet, title, subject, at, scorePct? }]`. `weekMinutes`
counts from Monday 00:00 Europe/London. Time is **quiz attempts this week** (about 1.5 minutes
per question) plus any lesson sit-time the learner session posts to `POST /api/learning/study-time`.
XP and mastery come from `SkillProgress`.
Since #1071 every learner page posts study time: `core/shell/useStudyHeartbeat.ts` (mounted once in
`App.tsx` for a signed-in student) counts 15-second ticks while the tab is visible and the student has
interacted in the last two minutes, and posts once a minute and on hiding the tab. Skill Quest topic
pages are skipped, because they report their own time. The server also reads the `learning_activity` log
(flashcards, roulette challenges, English Hub quizzes, worksheets): each day's minutes are the larger of
the tracked time and the estimate from quizzes plus logged activity, so nothing is counted twice.
Those activities feed the streak and `recent` too, and the detail route adds
`homework: [{ id, type, title, subject, dueAt, done, href }]` (latest ten). The parent list used to hardcode `weekMinutes: 0`, so
active children showed “0 min” even after they had been on Skill Quest.

**Learner routes are not behind the `parent-hub` flag** (#1130). `/api/learning/*` used `requireFeature('parent-hub')`, and that flag is limited to parents, so every student request got a 404. No study time was ever stored, and the heartbeat above was refused. The routes now require a signed-in session, and each handler checks for a student.

**The child's Revision Planner** (#1130). A student's planner sessions are kept on their account (`RevisionPlanSet`, `revisionPlans.ts`):

| Route | Who | Does |
|-------|-----|------|
| `GET /api/learning/revision-plans` | student | `{ plans, updatedAt }` |
| `PUT /api/learning/revision-plans` | student | replaces the list (up to 600, one per `id`; 1 MB body limit) |

The child detail adds `plans: [{ id, date, time, subject, topic, duration, completed, kind }]` for this week. `kind` is one of `skillquest`, `past-paper` or `other`. Notes are never sent. The child progress page lists them in a **Revision plan** card (planned or done).

### Switching into a child

`POST /api/parent/children/:id/session` with `{ password }` verifies the child's password, replaces the
parent's `rl_access` / `rl_refresh` cookies with a session for the child, sets an httpOnly
`rl_parent_return` cookie bound to that parent↔child pair, and returns `/skill-quest` for every
child mode. The client stores the child's year on the local profile, remembers the parent name in
`sessionStorage` (menu visibility only), and does a **full page load** to that year's Skill Quest
board, so no cached parent data survives into the child's account.

**Back to parent account** lives in the account menu (with My profile / Rewards Centre / …) and on
mobile in the drawer — not as a banner under the nav. It calls `POST /api/parent/session/return`
with no password; one tap restores the parent session from `rl_parent_return` and loads `/parent`.
A child who signed in on their own never sees the control (no return cookie, no `sessionStorage`
marker). The return cookie expires after 12 hours.
