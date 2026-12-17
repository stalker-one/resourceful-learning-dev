# Mobile auth contract

Token login for the native app, on the same accounts and passwords as the website
(`feature/mobile-token-auth`). The website's own `/api/auth/*` routes are unchanged — this
describes the three new routes under `/api/auth/mobile/*`, plus what the app needs to know about
routes it shares with the website.

All values in this document are fake examples. Never put a real password, token or user id here.

## Base URLs

**Local:**
```
http://localhost:5002/api
```

```bash
# server only
cd server
npm install
npm run dev          # API on :5002 — needs MONGODB_URI and JWT_SECRET in the repository-root .env

# or the full stack
docker compose up -d --build   # rl_client, rl_server, rl_engine, rl_postgres, rl_redis
```

**Live:**
```
https://learning.resourcefullearning.co.uk/api
```
Same-origin, not a separate API subdomain: the production site (`README.md`) is served by the
client container's own nginx, which proxies `/api` straight through to the server container
(`docs/infra/docker.md`) — the same way `client/src/utils/api.js` calls it on the web with plain
relative `/api/...` paths. The mobile app should point at this one host for everything, the three
new `/api/auth/mobile/*` routes included.

There is no separate `.env` for the server — the one file at the repository root
(`.env`, from `.env.example`) is what every service reads.

## The app must send requests without cookies

None of the three mobile routes below read or set a cookie. `POST /api/auth/mobile/login` never
sets `Set-Cookie`; `refresh` and `logout` take their token in the JSON body, never from a cookie
or the URL, and ignore any cookie the client happens to send. Store the two tokens this returns
(`expo-secure-store` or equivalent) and send the access token as `Authorization: Bearer
<accessToken>` on every other request — never a cookie header.

## Token lifetimes

| Token | Lifetime |
|---|---|
| Access token | 15 minutes |
| Refresh token | 30 days (resets on every successful refresh) |
| Absolute session cap | 90 days from the original login, however often it is refreshed |

These are the same defaults the website's session uses (`ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_TTL`
/ `SESSION_MAX_LIFETIME` in the root `.env`) — unchanged by this work.

## Endpoints

### `POST /api/auth/mobile/login`

Student accounts only. The role is decided on the server from the account's own record — there is
no `role` field to send, and sending one has no effect.

**Request**
```json
{ "email": "ada@example.com", "password": "correct-horse-battery" }
```

**Response — 200**
```json
{
  "accessToken": "<access token>",
  "refreshToken": "<refresh token>",
  "expiresIn": 900,
  "user": {
    "id": "665f1a2b3c4d5e6f7a8b9c0d",
    "email": "ada@example.com",
    "name": "Ada",
    "role": "student",
    "schoolId": "default",
    "emailVerified": true,
    "displayName": "ada_codes",
    "friendCode": "ADA123"
  }
}
```
`user` is the exact shape the website gets from `GET /api/auth/me` (`SessionUser`) — nothing
mobile-specific has been added to it.

**Errors**
| Status | Code | When |
|---|---|---|
| 401 | `INVALID_CREDENTIALS` | Unknown email, or a wrong password — same message either way |
| 403 | `WRONG_ROLE` | The account exists and the password is correct, but it is not a student account (e.g. a parent or teacher signing in) |
| 429 | `TOO_MANY_REQUESTS` | Too many failed attempts from this address, or the account itself is locked — shares its counters and lockout with the website's own `/api/auth/login` |

### `POST /api/auth/mobile/refresh`

**Request**
```json
{ "refreshToken": "<refresh token>" }
```

**Response — 200**: same shape as login (`accessToken`, `refreshToken`, `expiresIn`, `user`). The
refresh token in the response is a **new** one — the one sent in the request is now spent and
must be discarded.

**Errors** — 401 in every case, with a typed `code` so the app can say something useful:
| Code | Meaning |
|---|---|
| `SESSION_REPLACED` | Signed in again on another device (mobile sign-in only evicts another *mobile* session — never the website's) |
| `SESSION_IDLE` | The refresh token's own window elapsed without being used |
| `SESSION_EXPIRED` | The 90-day absolute cap was reached |
| `SESSION_REVOKED` | The token was reused after already being rotated away — see "Refresh retry behaviour" below |
| `SESSION_ENDED` | Logged out, or `logout-all` was called |
| `PASSWORD_RESET` | The account's password was reset, which ends every session on every device, web and mobile alike |
| *(none — plain 401)* | The token is unrecognised, or it is a **website** refresh token: a web and a mobile refresh token are only ever valid on their own endpoint, never the other's |

### `POST /api/auth/mobile/logout`

**Request** (either is enough; both may be sent)
```json
{ "refreshToken": "<refresh token>" }
```
`Authorization: Bearer <accessToken>` is also read if present.

**Response — 200**
```json
{ "success": true }
```
Ends this one device's session. It does not need to succeed with a specific error for an
already-ended session — logging out twice is harmless and still answers 200.

## Refresh retry behaviour — no grace period

Every refresh **rotates** the token: the one just used is marked spent, and a new one is issued.
If the app's request for a refresh succeeds on the server but the **response is lost** in transit
(a dropped connection, a timeout the app gives up on) and the app retries with the **same, now
already-spent** refresh token, the server cannot tell that apart from a stolen token being
replayed. **It revokes the entire session** (`SESSION_REVOKED`), including the new token the first
call actually issued — there is no grace window. The app must treat a `SESSION_REVOKED` response
to a retried refresh as "sign in again," not as a transient error to retry further, and should
design its own retry logic to avoid sending the same refresh token twice (for example, by not
retrying a refresh call once it is uncertain whether the first one was received).

## `GET /api/auth/me` with Bearer

Works today, unchanged, with either a cookie or a Bearer access token:
```
GET /api/auth/me
Authorization: Bearer eyJhbGciOi...
```
**200** `{ "loggedIn": true, "user": { ...same SessionUser shape as login... } }`, or **401**
`{ "loggedIn": false }` when signed out or the token has expired. This is the one endpoint to poll
to confirm the access token is still good, rather than guessing from its own expiry.

## Other student endpoints over Bearer

Most of the app's actual feature routes — `GET /api/subscription/status`,
`/api/skillquest/*`, flashcards, exam-plan, and more — are gated by the legacy `studentAuth`
middleware, not `/api/auth/me`'s own `requireAuth`. This work taught `studentAuth` to also accept
`Authorization: Bearer <accessToken>` when there is no cookie, so every one of those routes already
works for the app with no changes of their own — **as long as the token's role is `student`**; any
other role is refused there even though the token itself is valid.

**Not covered** — these still work only with a cookie, and `Authorization: Bearer` does nothing
for them: `adminAuth` (the admin console) and `studentOrAdminAuth` (used by a couple of reporting
routes that accept either role). Neither is a route the app needs.

## Where subscription status, year group and key stage come from

- **Subscription status**: `GET /api/subscription/status`, gated by `studentAuth` — now reachable
  the same way as any other `studentAuth` route, over Bearer. No change in this work beyond that.
- **Year group and key stage: nothing server-side exists yet.** Today this is 100%
  browser `localStorage`, under the key `studentProfile:<userId>` (`client/src/utils/profile.js`),
  with the year group / key stage fields themselves (`yearGroup`, `yearGroupName`, `keyStage`,
  `gradeName`, `gradeId`) read and written by `client/src/utils/learnerCurriculum.ts` inside that
  same stored object. A phone is a second device with no access to the website's `localStorage`,
  so **the app has nothing to read here today** — this is a real, separate gap (tracked on the
  mobile app's own branch, `feature/mobile-app`, as `docs/mobile/BACKEND_CHANGES.md` #4 — not part
  of this tree), not something this piece of work adds a field for.
