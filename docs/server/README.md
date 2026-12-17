# Server guide (`server/`)

Express + TypeScript gateway. Owns authentication, sessions, RBAC and tenancy, billing, Skill Quest and legacy content, the One Learning Profile, persistence of tool artefacts, and the relay to the AI engine. The core + module structure below landed with #27; the pre-Sprint-2 routers live under `src/legacy/` and are migrated into modules one at a time.

## Toolchain (Sprint 0)

- `tsconfig.json`: `NodeNext`, `strict`, `allowJs`, `outDir: dist`.
- `npm run dev` → `tsx watch src/main.ts`; `npm run build` → `tsc` (TypeScript **and** the legacy JavaScript under `src/legacy`, via `allowJs`); `npm start` → `node dist/main.js`. The Docker `prod` target builds `dist/` in its own stage.
- `npm test` → Vitest + supertest against an in-memory MongoDB (`mongodb-memory-server`: one instance per run, one database per test file; the binary is cached in `~/.cache/mongodb-binaries`).
- Feature flags: `FEATURES_ENABLED` (comma-separated allowlist; empty = defaults). `GET /api/features` returns `{ features: { "<key>": { enabled, roles?, plans? } } }`. `isFeatureEnabled(key, user)` and `requireFeature(key)` guard module routes (404 when off).

## Shared contracts

`server/src/types/` is the source of HTTP contract types for new tools. The client imports them via `@contracts/*`. Zod schemas (Sprint 2+) should infer those types rather than duplicating them. A `packages/contracts` workspace is not used yet — add one only if a third package needs the same types.


## Structure

Delivered (#27): `main.ts`, `app.ts`, `core/{config,logger,errors,validation,db,features}`, `modules/{index,types,health,features,tools-hub,legacy}`, `src/legacy/**` (the old `routes/ middleware/ models/ utils/ queues/ config/`, unchanged apart from logging) and the `src/test/` harness. Everything else below is the target for the following Sprint 2/3 issues.

```
server/src/
  main.ts                    boot: dotenv → config → db → app → listen; SIGTERM/SIGINT close the server and Mongo
  app.ts                     express app factory (middleware order, module mounting, 404, error handler)
  core/
    config/                  zod-validated env → typed settings (ConfigError lists every problem; MONGODB_URI required outside tests)
    logger/                  pino, request id via AsyncLocalStorage (x-request-id honoured/echoed), redaction; `log` console-shaped shim for legacy JS
    errors/                  AppError(code, status, message, details), notFound, errorHandler → { code, message, details?, requestId }
    validation/              validate({ body, query, params }) → 400 VALIDATION_ERROR with zod issues
    db/                      mongoose connect/disconnect, readiness for /api/health
    auth/                    session issue/refresh/revoke, password hashing, email verification, OAuth (Google)
    rbac/                    roles, permissions, requireAuth/requirePermission, tenancy helpers
    security/                helmet, cors, rate limits (Redis), csrf, body limits, upload validation
    features/                feature flags (env → GET /api/features)
    engineGateway/           HTTP + SSE client to the engine, service secret, user-context signing, timeouts, retries
    learningProfile/         XP, streaks, activity, mistakes, mastery — the shared learner model + events
    mailer/                  provider abstraction (SMTP / API) + templates
    cache/                   Redis helpers
    events/                  typed in-process domain event bus
  modules/
    index.ts                 listModules() + registerModules(app, { config }): a module with `feature` mounts only while that flag is on
    types.ts                 ServerModule { key, feature?, mount(app, ctx) } — modules never import each other
    health/ features/ tools-hub/                                               (mounted first)
    legacy/                  every src/legacy router mounted with its original prefix, in the original order (mounted last)
    auth/ users/ schools/ billing/ skill-quest/ packs/ past-papers/ admin/ …   (existing capabilities, migrated out of legacy/)
    worksheets/ exam-plan/ test-me/ …                                          (new tools)
    lesson-studio/           LessonStudio: access, profile, today, classes, timetable, lessons, templates, schemes, evaluations, testkit
  legacy/                    routes/ middleware/ models/ utils/ queues/ config/ — pre-Sprint-2 JavaScript, migrated module by module
  test/                      globalSetup (memory Mongo), setup (per-file database), testApp(env, modules?)
  types/                     shared TS types, zod-inferred contracts exported for the client
```

Adding a module: create `src/modules/<key>/index.ts` exporting a `ServerModule`, add it to `listModules()` **before** `legacyModule`, give it `feature: '<key>'` when it is a flagged tool, and put its tests next to it using `testApp()` from `src/test/app.ts`.

Runtime: `tsx` in development (`npm run dev`), `tsc` build for the Docker image. Tests: Vitest + supertest with `mongodb-memory-server` and an in-memory Redis.

## Request pipeline

```
requestId → logger → helmet/cors → body parsers (raw for Stripe webhook) → cookies → rateLimit
 → session (rl_access / silent refresh path) → route: validate(zod) → authorize(policy) → service → respond
 → error handler (AppError → {code, message, details?, requestId})
```

Standard error body: `{ "code": "WORKSHEET_QUOTA_EXCEEDED", "message": "…", "details": {...}, "requestId": "…" }`. Codes are `UPPER_SNAKE`, prefixed by the feature key for feature errors. Built-in codes: `NOT_FOUND` (unknown `/api/*` path, or a feature whose flag is off), `VALIDATION_ERROR` (`details.issues[] = { path, message }`), `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `UNAUTHORIZED`, `FORBIDDEN`, `INTERNAL_ERROR` (500; `details.error` only outside production). Legacy routes under `src/legacy` still answer their own `{ message }` bodies until each is migrated.

## Auth & RBAC (Sprint 2)

**Shipped in #28** — `src/core/auth` (the mechanics) and `src/modules/auth` (the endpoints):

| Route | What it does |
|-------|--------------|
| `POST /api/auth/register` | Create an account and start a session |
| `POST /api/auth/login` | One sign-in for every role; `role` is the page the visitor came from and a mismatch is refused |
| `POST /api/auth/refresh` | Rotate the refresh token and mint a new access token |
| `POST /api/auth/logout` | End this device's session |
| `POST /api/auth/logout-all` | End every session the account has |
| `GET /api/auth/me` | Who is signed in (`401 { loggedIn: false }` for a stranger) |
| `PUT /api/auth/profile` | Change the private real name |
| `POST /api/auth/password/forgot` | Ask for a reset link. **Always 202**, account or not (#883) |
| `POST /api/auth/password/reset` | Spend the link: new password, every session ended |
| `GET/POST /api/friends/*` | Student identity, lookup, requests and blocks ([spec](../tools/friends.md), #538) |

- Cookies: `rl_access` (JWT, 15 min, path `/`) and `rl_refresh` (opaque, rotating, 30 d, path `/api/auth/refresh`), both `httpOnly; SameSite=Lax`, and `Secure` outside development. The refresh cookie's path means an ordinary API call can never carry it.
- `sessions` holds a **keyed hash** of each refresh token, never the token: the database alone cannot mint a session. Rows expire with the token (TTL index).
- Every login starts a **family**; each refresh rotates within it. Presenting an already-rotated token revokes the whole family and puts it on a Redis denylist that `requireAuth` checks, so access tokens already issued stop working too.
- Passwords: bcrypt cost 12, constant-time comparison, one message for "wrong password" and "no such account"; a weaker hash is upgraded when its owner signs in.
- `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` are required outside tests — the server refuses to boot without them.
- Middleware: `requireAuth` (401 unless a live session), `optionalAuth`, `requireRole(...)`. `requirePermission` and the tenancy helpers arrive with #29 and #30.
- Client: `utils/api.js` retries once after `POST /api/auth/refresh` when a call comes back 401, so a fifteen-minute access token is invisible to the learner.
- **Migration bridge:** a session also sets `student_token` (and `admin_token` for a platform admin) so the routers still under `src/legacy` keep working from the same sign-in. Both go when those routers take `requireAuth` (#29, #30).
- **Password reset (#883)** — `POST /api/auth/password/forgot` answers **202 whether or not the
  address has an account**, because a 404, a different message or a different latency all answer
  "is this person registered here". A mailer that fails is logged and still answered 202, for the
  same reason; `EMAIL_DISABLED` (503) is the one refusal that is true for every address alike.
  The token is 32 random bytes, stored only as its sha256 with a **one-hour** expiry — against
  verification's 48, because a reset link *is* the account until it expires. Spending it runs
  `passwordProblem` again with the account's own email in hand, then revokes every session with
  reason `password-reset`: the refresh token is what a stolen password leaves behind.
- Still to come: Google OAuth and the permission matrix. See `docs/architecture/roles-and-permissions.md`.

### In front of the session (#631)

The session itself was sound; what was missing was everything before it.

| Route | What guards it |
|-------|----------------|
| `POST /api/auth/register` | `AUTH_REGISTER_PER_HOUR` per caller address per hour, default 15 — counts **created accounts** only (failed validation does not burn the quota, #778) |
| `POST /api/auth/login` | 40 **failures** per address per 15 min, plus a per-account lockout |
| `POST /api/auth/verify/request` | signed in, 5 per address per hour; `503 EMAIL_DISABLED` while `EMAIL_ENABLED=false` |
| `POST /api/auth/verify/confirm` | the token is the proof, so no session is needed; 20 per address per hour |

- **Why failures and not requests on sign-in.** A secondary school is one address. Counting arrivals would refuse thirty pupils at nine o'clock, so `limitFailures` in `core/http/rateLimit` is told about a request only when it did not work, and a class signing in successfully never moves the counter. The per-account lockout does the real work against a spray.
- **Lockout** (`core/auth/lockout`): 8 wrong passwords inside 15 minutes locks the account for 1 → 5 → 15 → 60 minutes as it keeps happening, remembered for a day. The check runs **before bcrypt** and is refused with the same code, message and status as a wrong password, so a lock is not a way of discovering that an account exists. An address that does not exist is counted too, and one successful sign-in clears the failures and the ladder.
- **The registration cap is configurable** (`AUTH_REGISTER_PER_HOUR`), because a fixture that makes twenty accounts from one address is not an attack. The test setup lifts it and the one test that is about the cap sets its own low value (#645) — a suite tripping a production limit is how a limit ends up quietly disabled.
- **Counters** live in the shared cache — `Cache.incr` is atomic in Redis (`INCR` plus a one-time `EXPIRE`) and inherently so in the memory backend. A Redis outage answers 0, which reads as "below the limit": a cache blip must make us slower to notice an attack, never lock the front door.
- **Passwords** (`core/auth/passwordPolicy`): ten characters minimum and a screen against the guessed-first list, compared across leetspeak spellings (`P@ssw0rd` → `password`), against the account's own mailbox and against each word of its owner's name. No composition rules — a required capital turns `password` into `Password1`, which is the first guess anybody makes.
- **Welcome email** (#1084): `POST /api/auth/register` sends every new member the welcome message in `modules/auth/welcomeEmail.ts`, through the shared mailer and `renderEmail`, greeting them by first name ("Hi there" when the name field holds no plain name, so a URL typed there never reaches an inbox). It is not awaited and never fails the sign-up. Child profiles added by a parent, admin-created users and game test accounts do not receive it. Test runs force `EMAIL_ENABLED=false`. Every email shows **Resourceful Learning** as the sender name (`senderOf` in `core/mailer`, #1088); `EMAIL_FROM` stays the bare mailbox the server signs in as.
- **`emailVerified`** is on the account and on every session, defaulting to false and set only when a link is followed. It is honestly false for every account that exists today, because nothing can send the link yet; the school referral totals read it rather than assuming (#630). Delivery is #636.

## Engine gateway (`src/core/engineGateway`, #35)

The single path to the AI engine (ADR-0003). Modules get it as `ctx.engine` (null when
`ENGINE_BASE_URL` / `ENGINE_SERVICE_SECRET` are unset; `requireEngine(ctx.engine)` → 503
`ENGINE_NOT_CONFIGURED`).

- `engine.get(path, { query, user })`, `engine.post(path, { body, user })`, `engine.request(method, path, opts)`
  → JSON. Headers on every call: `x-service-secret`, `x-request-id` (propagated from the request
  logger), and for a user `x-user-context` (base64 JSON `{user_id, role, school_id, plan?, weak_areas?}`)
  + `x-user-signature` (HMAC-SHA256 of the encoded context with the service secret; the engine
  verifies it whenever present). `engineUserFor(req)` builds the context from the legacy session
  (role/plan from the User document, school `default` until #30).
- Timeouts per call class: `read` 10 s (GET), `generate` 120 s (POST), `stream` 60 s idle gap
  between events (`ENGINE_TIMEOUT_*_MS`). Timeouts → 504 `ENGINE_TIMEOUT`.
- Retries: idempotent calls (GET by default) get 2 retries on network failures and **bare**
  502/503/504. An engine error envelope (`{ error: { code } }`) is never retried and passes through
  with the engine's code and status (`NOT_FOUND`, `SYNC_PENDING`, `LLM_BUDGET_EXCEEDED` …), so a
  healthy engine saying "no" never trips the breaker.
- Circuit breaker: `ENGINE_BREAKER_THRESHOLD` consecutive transport failures open it for
  `ENGINE_BREAKER_COOLDOWN_MS`; while open every call fails fast with 503 `ENGINE_UNAVAILABLE`
  (`details.breaker: "open"`); one trial call closes it again. State is on `GET /api/health`
  (`engine: { configured, breaker, consecutiveFailures }`).
- `engine.stream(path, { body, user })` → async iterator of `{ event, data, id }` parsed from the
  engine's SSE; `relaySse(req, res, events, { heartbeatMs, onEvent })` writes them to the browser
  (`text/event-stream`, `X-Accel-Buffering: no`, `: ping` every 15 s), cancels upstream when the
  client disconnects, and — because headers are only sent once the first event arrives — turns an
  engine refusal into the normal JSON error body.

**Jobs** (`src/core/jobs`, `tool_jobs`): `createJob({feature, userId, input})` → `markRunning(job,
engineJobId)` → `updateProgress` → `markSucceeded({resultRef, result})` / `markFailed({code,
message})`; `hashInput` for duplicate detection; `serializeJob` for the wire. Shared routes
(`src/modules/jobs`, learner session required, owner only): `GET /api/jobs/:id` and
`GET /api/jobs/:id/events` (relays the engine's `/jobs/{engineJobId}/events`; a finished job gets
one terminal event; a queued job without an engine id is 409 `JOB_NOT_STREAMABLE`).

**Curriculum proxy** (`src/modules/curriculum`): `GET /api/curriculum/{key-stages|keystages,
years?keyStage, subjects?keyStage&yearGroup, units?subjectId&keyStage&yearGroup, topics?unitId,
topics/:id, search?q&…}` → engine `/curriculum/*` (#42), re-keyed to the picker's `{ id, name }`
options (topics add `unitId` and `skills`), cached `CURRICULUM_CACHE_TTL_S` (300 s) in Redis
(`src/core/cache`; in-memory fallback when `REDIS_URL` is unset or down; `X-Cache: HIT|MISS`).
No sign-in required (public curriculum metadata); a signed-in learner's context is forwarded.

## Learning profile (shared learner model)

Feature modules never write each other's data; they call `learningProfile` or emit events:

- `recordAttempt({ userId, source: 'test-me'|'quiz'|'worksheet', topicRef, questions[] })` → updates mastery, streak, XP; emits `attempt.recorded` (Mistake Bank listens).
- `recordActivity({ userId, feature, minutes, ref })` → activity log (Parent Weekly Brief, planner adherence).
- `getWeakAreas(userId, { subject?, limit })` → for "Use my weak areas", Revision Roulette, What Should I Revise.

## Persistence conventions

- Mongoose models per module, collection names prefixed by feature key (`worksheet_documents`, `exam_plan_plans`).
- Every document has `schoolId` where tenancy applies; indexes declared in the model; `lean()` for reads.
- Migrations: `server/src/migrations/<timestamp>-<name>.ts` run by `npm run migrate` (idempotent).

## Security checklist (Sprint 2)

- No default secrets (`config` throws if `ACCESS_TOKEN_SECRET` etc. are missing).
- Rate limits: global per IP, stricter on `/auth/*`, `/tools/*` per user; `429` with `Retry-After`.
- CSRF double-submit token for cookie-authenticated mutations; `SameSite=Lax`.
- Uploads: allow-list of MIME types verified by magic bytes, size caps, randomised names, served with `Content-Disposition` where appropriate.
- Helmet CSP tuned for YouTube/Google Slides embeds; `X-Frame-Options` for admin.
- Audit log for auth events, role changes, admin actions.

## Local bootstrap

The server no longer creates users on boot. Create the first admin (and optionally an owner) with env vars, then:

```bash
cd server
npm run bootstrap
```

Required: `MONGODB_URI`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`. Optional: `BOOTSTRAP_OWNER_EMAIL` and `BOOTSTRAP_OWNER_PASSWORD` (both or neither). Existing users are left unchanged, including passwords.

`JWT_SECRET` is mandatory. The process exits on start if it is unset. After bootstrap, change any previously seeded live-database passwords in MongoDB — do not put those values in git.

## Testing

- `npm test` → Vitest. Test files `*.test.ts` (or existing `*.test.js`) next to code or under `src/`.
- **The suite never reads the repository `.env`.** `src/legacy/config/env.js` loads it at import time
  for the running server, but returns immediately when `NODE_ENV=test` (#836) — otherwise every test
  file silently inherits the developer's configuration and the suite says one thing here and
  another on a runner that has no `.env` at all. Three tests were doing exactly that.
  A test that needs a setting **names it**: pass it to `testApp({ ... })` or `loadConfig({ ... })`,
  or, for anything resolved from `process.env` at request time (feature flags go through
  `featureVerdict`, which reads `process.env.FEATURES_ENABLED`), set it in `beforeAll` and remove
  it in `afterAll`. `src/test/setup.ts` holds only what the whole suite needs.
- Required suites (Sprint 2+): auth (register/verify/login/refresh/rotation/reuse), RBAC matrix (each role × representative endpoints, cross-school denial), validation errors, engine gateway (mocked engine, SSE relay), learning profile events.
