# Roles, tenancy and permissions

## Entities

- **School** — the tenant. Every user belongs to exactly one school. A seeded **default school** ("Resourceful Learning") holds all individual sign-ups (students, parents, independent teachers). Custom schools are created through the *school sign-up* flow and owned by a `school_admin`.
- **User** — `role` ∈ `platform_admin | school_admin | teacher | parent | student`, `schoolId`, verification and auth-provider fields, subscription fields (individual plans) or school licence.
- **Links** — `parent ↔ student` (family), `teacher ↔ class ↔ student` (school). Links are the basis of "my children" / "my students" access.

## Roles

| Role | Scope | Can |
|------|-------|-----|
| `platform_admin` (Administrator) | Whole platform | Everything: all schools, users, content, chats/reports, privacy requests, payments/invoices, feature flags, site settings, engine dashboards |
| `school_admin` | Own school | Manage the school profile, teachers, students, parents, classes, school licence/billing; view school-wide progress; use all tools |
| `teacher` | Own school; own classes | Manage assigned classes and their students; create/assign content (worksheets, quizzes, plans); view student progress; use all tools |
| `parent` | Own children | Link/manage children; view their progress, briefs and plans; use tools on a child's behalf ("Help My Child", planner) |
| `student` | Self | Own key stage/year/subjects, resources, learning profile, tools and games. **XP, levels, streaks, trophies, rewards and student leaderboards belong only to this role.** Parents and teachers may *view* authorised children or classes on `/leaderboard` but never appear as ranked competitors (#544). |

Legacy mapping: current `admin` → `platform_admin`; `isOwner` → a `platform_admin` flag on internal accounts; `student/teacher/parent` unchanged and attached to the default school by migration.

Homes: student `/` (profile `/profile`), parent `/parent`, teacher `/teacher`, school / tuition centre (`school_admin`) `/school`, platform admin `/admin/dashboard`. Parent, teacher and school hubs hide and refuse student gamification APIs (`GET /api/skillquest/summary`, `GET /api/skillquest/leaderboard`, `POST /api/skillquest/progress`, `GET|POST /api/rewards`).

## Permission model

Permissions are `resource:action` strings checked server-side by `requirePermission(...)` after `requireAuth`. Ownership/tenancy is enforced in services by filtering on `schoolId` and link tables — a role check alone is never sufficient.

| Permission | platform_admin | school_admin | teacher | parent | student |
|------------|:-:|:-:|:-:|:-:|:-:|
| `platform:*` | ✔ | | | | |
| `school:read` (own) | ✔ | ✔ | ✔ | | |
| `school:manage` (own) | ✔ | ✔ | | | |
| `users:manage` (own school) | ✔ | ✔ | | | |
| `class:manage` (own) | ✔ | ✔ | ✔ | | |
| `student:progress:read` | ✔ | own school | own classes | own children | self |
| `tools:use` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `tools:assign` (to students) | ✔ | ✔ | ✔ | own children | |
| `content:manage` (Skill Quest CMS) | ✔ | | | | |
| `billing:manage` | ✔ | own school | | self | self |
| `reports:read` (mistake reports, chats) | ✔ | own school | | | |

## Plans

A feature flag can restrict a tool by **role** and by **plan**, both declared in
`core/features/catalogue.ts` and enforced by `requireFeature(key)` on the route. The two refusals
are deliberately different:

| Refused by | Answer | Why |
|------------|--------|-----|
| the flag being off | `404 NOT_FOUND` | we do not admit the feature exists here |
| a role that may never use it | `404 NOT_FOUND` | same — nothing to leak |
| the person's **plan** | `402 PLAN_REQUIRED`, with `details.plans` | they have an account and a way in; a 404 would just look broken |

So the client can read `details.plans` and offer the upgrade that would unlock the tool, rather
than showing a dead end. `GET /api/features` publishes the same `plans` per key, which is how a
tool can be shown locked before it is opened.

### One Subject is bought for a subject (#562)

A plan list cannot express it, so it is its own check, in one place per side:

| Where | What |
|-------|------|
| the tools (worksheets, Test Me, Revision Roulette) | `assertSubjectAllowed` / `assertSubjectsAllowed` in `core/entitlements/subjects.ts`, on the `subjectId` in the request body |
| the legacy reads (Skill Quest topic, unit quiz lookup, `/api/quizzes/:id` and its attempt) | `refuseWrongSubject` in `core/entitlements/refuse.ts`, on the Mongo subject key |
| the client | `subjectAllowed` in `core/features/subjects.ts`, which mirrors the same rule |

The answer is the plan gate's 402 `PLAN_REQUIRED`, with `details.subject`, `details.allowed` and
the plans that lift the restriction — so a page can say *your plan covers Maths* without a second
request.

Three things worth knowing before changing any of it:

- **Science means Science.** Physics, Chemistry, Biology, Combined and Triple are all the Science
  subscription (`canonicalQuizSubject`): the upper key stages split the subject, the pricing page
  sells it whole, and a learner who bought Science and is refused Chemistry in Year 10 has been
  mis-sold. Both sides canonicalise before comparing.
- **It fails open on an unknown subject**, and logs. Blocking a paying customer because a
  curriculum lookup was briefly unavailable is the worse mistake, and an unresolvable subject id
  does not generate anything useful anyway.
- `User.canAccessSubject()` on the model expresses the same idea and predates all of this. Nothing
  calls it; `subjectVerdict` is the live rule.

In the UI, the subject grid (`ui/CurriculumCards`) takes a `locked` predicate, which every tool
feeds from `useSubjectLock()`, and `SubscriptionGuard` takes the `subject` of a page. A page that
only learns its subject from what it fetched — a topic, a quiz, a pack — calls `useSubjectClaim()`
instead and the guard swaps itself for the upgrade state, including when the refusal is the 402.

Which plans, from the pricing page: "revision tools & AI quizzes" are sold under Full Access, and
Family Access is "everything in Full Access", so those two always travel together.

| Tool | Plans |
|------|-------|
| Test Me in 5, Revision Roulette, My Exam Plan, and the later waves | `full-access`, `family-access` |
| Worksheet Builder | **none** — see below |
| Tools hub, Parent Hub, Teacher Hub, Rewards Centre | none; role-gated only |

**A tool gets a `plans` entry only when having no plan at all means no access.** The Worksheet
Builder keeps generation refusals in `worksheets/policies.ts` instead of a catalogue `plans` list
(#887): a free account gets `402 PLAN_REQUIRED` ("Please subscribe to a package to generate the
worksheet."), and paid plans still rise through monthly quotas (15 on One Subject, 50 on Full
Access).

One further rule is not expressible as a plan list: One Subject is bought *for a subject*, and
`User.canAccessSubject()` is the check for that. It is enforced where a subject is chosen, not by
the flag.

### What the learner sees before the refusal (#563)

The server stays authoritative; the hub's job is to stop promising what the API will refuse. The
Tools & Games cards therefore have three states, not two:

| State | Card | Where it goes |
|-------|------|---------------|
| flag off | "Coming soon" behind a lock, muted | nowhere — not clickable |
| on, and the plan includes it | its own colour, "Live", the tool's own call to action | the tool |
| on, but the plan does not | "Included in Full Access", lock mark on the artwork | `/pricing?plan=<first plan>`, which opens on that card |

`buildToolCards(flags, registered, viewer)` makes that decision from the `plans` published on
`GET /api/features` and the viewer's own plan, which `useViewerPlan()` reads from
`GET /api/subscription/status` — the one place that already resolves an admin, an owner, a
complimentary tester and a child on a family plan to the plan the server will gate on. Nothing is
locked until that answer is in: telling a paying customer to buy what they own is worse than a
lock appearing a moment late.

The Worksheet Builder card stays open so learners can explore the wizard; generation itself asks
free accounts to subscribe (`GET /api/worksheets/quota` + `PLAN_REQUIRED` on create, #887).

## Every route, and what it costs (#564)

The audit, so the next page added has an answer to copy. Four kinds:

- **public** — anyone, signed in or not. The marketing site and everything a buyer needs to buy.
- **free** — a signed-in account, no plan needed.
- **paid** — needs an active subscription. Behind `RequireSubscription` (a route group) or its own
  `SubscriptionGuard`.
- **plan** — needs a *particular* plan. Behind `RequirePlan`, which `buildRoutes` wraps around any
  feature route whose flag carries `plans` — one place, so a new tool cannot forget.

| Route | Kind | Behind |
|-------|------|--------|
| `/`, `/about`, `/how-it-works`, `/for-parents`, `/for-schools`, `/privacy`, `/terms`, `/coming-soon` | public | — |
| `/pricing`, `/subscription/success` | public | — (a buyer must reach these) |
| `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email` | public | — |
| `/english-hub`, `/english-hub/:slug` | public | — (read routes carry no auth; see the catalogue note) |
| `/invite/:code` | public | — (an invite must open before you have an account) |
| `/profile` | free | `RequireAuth` + `RequireRole student` |
| `/leaderboard`, `/onboarding` | free | `RequireAuth` |
| `/tools` | free | — (a catalogue; each tool answers for itself) |
| `/worksheets`, `/worksheets/new`, `/worksheets/:id` | free browse | — (open the builder; **generate** needs a package — 402 `PLAN_REQUIRED`, #887) |
| `/parent`, `/teacher`, `/school`, `/rewards` | free | role on the flag (+ `StudentGuard` on rewards) |
| `/past-papers` | public | — (free funnel: browse and open papers with no login; #885) |
| `/packs`, `/subject` | paid | `RequireSubscription` |
| `/packs/:id`, `/skill-quest`, `/skill-quest/topic/:id`, `/quiz/:id` | paid | their own `SubscriptionGuard` |
| `/test-me…`, `/roulette…`, `/exam-plan…`, `/word-quest…` | plan | `RequirePlan` from the flag's `plans` |
| `/admin/*` | admin | `admin_token` + `AdminShell` |

So a signed-in account with no subscription reaches the marketing pages, pricing, Past Papers,
its own profile and leaderboard, the Tools & Games catalogue and the Worksheet Builder — and
nothing else that is paid.

Two things this audit deliberately did **not** do:

- `/pricing` and `/subscription/success` stay public. Putting the paywall in front of the page
  that sells the plan is the one mistake that costs sign-ups.
- The English Hub stays public. The pricing page badges English as included in Full Access, but its
  read routes have no auth middleware at all, so a `plans` entry would answer 402 to every
  visitor. Paywalling it is a product change, not a catalogue line.

A paid page renders nothing until the answer is in — `SubscriptionGuard` shows its loading state
and `RequirePlan` a skeleton — so content never flashes before the guard resolves.

### Where this is still only the page (#588)

The tools are enforced on both sides: `requireFeature` answers 402 to a request the plan does not
cover, whatever made it. The **legacy content reads are not**. `GET /api/skillquest/topic/:id`,
`GET /api/quizzes/:id` and the study packs check only that someone is signed in, so an account with
no subscription is turned away by the page and served by the API.

Measured on the local stack: a free learner gets 200 on a Skill Quest topic and on a quiz, while
the same requests for a subject outside a One Subject plan correctly give 402. The guards in this
section are therefore the product experience, and #588 is what makes them the rule. Anything moved
into the paid list here should be checked against its endpoint, not just its route.

**Past Papers is a free funnel (#885).** `/past-papers`, `GET /api/past-papers` and
`GET /api/past-papers/filters` are public (no login, no plan). Marking a paper complete still asks
guests to sign in so progress can live in the learner profile.

## Sessions

- One session model for all roles: `rl_access` (JWT, 15 min) + `rl_refresh` (opaque, rotated on every use, reuse-detection revokes the family). Both `httpOnly; Secure; SameSite=Lax`.
- **One live session per account.** Signing in ends this account's other sessions; the displaced device's access token stops working at once and its refresh is refused with a reason it can show the person. `SESSION_SINGLE_DEVICE_EXEMPT_ROLES` (default `platform_admin`) keeps concurrent sessions for the roles that need them.
- **Two lifetimes.** `REFRESH_TOKEN_TTL` (default `30d`, ADR-0008) is the idle window and slides on every rotation, so an account used within it stays signed in. `SESSION_MAX_LIFETIME` (default `90d`, `0` = uncapped) is the hard cap measured from the login itself, which rotation cannot extend.
- A refused refresh carries the reason as its error code: `SESSION_REPLACED`, `SESSION_IDLE`, `SESSION_EXPIRED`, `SESSION_REVOKED` or `SESSION_ENDED`.
- Admin UI uses the same session; `platform_admin` routes are additionally protected by `requirePermission('platform:*')` and (later) 2FA.
- Service-to-service: server → engine uses `x-service-secret` plus a signed `x-user-context` (user id, role, school id) so the engine can scope caches and quotas without doing auth itself.

Decision records: [ADR-0004](decisions/ADR-0004-unified-auth-rbac.md), amended by [ADR-0007](decisions/ADR-0007-session-rules.md) and [ADR-0008](decisions/ADR-0008-thirty-day-idle-window.md). `POST /api/auth/refresh` also renews the legacy `student_token` / `admin_token` cookies until the legacy routes are migrated.

## Plans given by hand (#598)

Stripe is not the only way onto a plan. `platform_admin` can put an account on one from **Users &
roles** in the admin console — the teacher on a licence agreed over email, a school's staff, a
goodwill month after a support case, a payment that half-landed.

- `PUT /api/admin/plans/users/:id` grants, `DELETE` revokes, both behind `adminAuth` and nothing
  else. `GET /api/admin/plans/grants` is the history.
- A grant writes exactly the fields a Stripe purchase writes — active flag, plan, subject, expiry
  — because every gate reads the user document through `resolveSubscriptionAccess`. There is no
  second kind of entitlement to reason about.
- Optional `trialDays` of 7 or 14 (#899) starts a free trial: expiry is derived from the length,
  premium unlocks for that window, and `freeTrialClaimed` is set so Checkout will not offer
  Stripe's trial again for the same email.
- **Nothing is sent to Stripe.** An admin grant is not a subscription: no invoice, no renewal,
  nothing to cancel. Where Stripe is paying, Stripe stays the source of truth, the console says so
  before you act, and the next webhook will overwrite a grant that disagrees with it.
- Every action is recorded in `PlanGrant` — who, to whom, which plan, until when, trial days, and
  why. A revoke keeps the row; the history is the point.
- A One Subject grant must name its subject, and the subject lock honours it like any other.
