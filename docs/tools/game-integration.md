# Game integration (#993)

Links an external game to RL student accounts: students sign in to the game **through RL**, and the
game reads their profile and adds XP to their RL account.

## Feature key

`game-integration`. On by default, and listed in `SHIPPED_PAGE_FLAGS` so a production allowlist of
tools cannot switch a live game off. The game's routes also need an API key with the `game` scope.

## Who uses what

| Who | Where | Can |
|---|---|---|
| RL admin | Admin → **API Keys** page, **Game integration** panel | Everything below, plus the game's name, the XP rules, the sign-up link and **game developer logins** |
| Game developer | `/game-developer`, with the login an admin created (`game_dev_token` cookie) | The same panel, but they can only change the addresses students are sent back to, the game's API keys and test accounts. They get no other admin access, and `admin_token` APIs refuse them |
| Student | `/game/authorize` | Allow the game, then go back to it with a one-time code |

The panel's **Copy guide for the developer** button puts everything below, with real URLs, on the clipboard.

## 1. Sign-in (the RL sign-in page; the game never sees passwords)

1. The game sends the student to `https://<RL>/game/authorize?redirect_uri=<registered address>&state=<random>`.
2. A signed-out student signs in first (`/login?next=…`) and comes back. RL asks "Play <game> as <username>?". **Allow** calls `POST /api/game/authorize` (student session), which makes a one-time code. Only its hash is stored, and it lasts 5 minutes.
3. RL sends the student to `redirect_uri?code=…&state=…`. Codes only ever go to an address saved in the panel: an exact match, https or `http://localhost`.
4. The game's **server** calls `POST /api/v1/game/token` `{ code, redirectUri }` with `x-api-key`. The answer is `{ accessToken, tokenType: "Bearer", expiresIn, student }`. Each code works once.
   - The token is a JWT (audience `rl-game`) tied to the API key it was issued to, so another game's key cannot use it.
   - It lasts `tokenTtlHours` (default 7 days).

## 1b. Sign-in and sign-up on the game's own screens (#1169)

The game server is ours, so it may take a student's email and password itself. Both calls come from the game's **server** with its `x-api-key`, never from the browser. Both answer like `/token`: `{ accessToken, tokenType, expiresIn, student }`.

| Method | Path | Body | Answer |
|---|---|---|---|
| POST | `/api/v1/game/login` | `{ email, password }` | 200 token. Wrong password and unknown email both get `401 INVALID_CREDENTIALS`; repeated failures lock the account (the same lockout as RL sign-in); parents and teachers get `403 GAME_STUDENTS_ONLY` |
| POST | `/api/v1/game/signup` | `{ name, email, password, age, username?, parentEmail? }` | 201 token. RL password and username rules apply; `409 EMAIL_IN_USE` / `DISPLAY_NAME_IN_USE` |

**Age:** under 13 (`parentEmail` must be given and must differ from `email`), RL stores `signupAge` and `parentEmail` on the account and emails the parent that the account exists and how to have it removed (`parentNotifiedAt`). From 13 the student signs up with no parent. Every game sign-up gets the normal welcome email (`core/mailer/welcome.ts`) and is marked `signupSource: 'game'`. `GET /config` lists these under `nativeAuth`.

These have no per-address rate limit, because every call comes from the one game server; the per-account lockout still applies.

## 2–3. Profile and XP

Every call sends `x-api-key: <game key>`. Calls about a student also send `Authorization: Bearer <accessToken>`.

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/api/v1/game/config` | — | game name, sign-in and sign-up links, XP rules |
| POST | `/api/v1/game/token` | `{ code, redirectUri }` | student token + profile |
| GET | `/api/v1/game/me` | — | `{ student: { id, displayName, xp: { total, game, skillQuest } } }` |
| GET | `/api/v1/game/xp` | — | `{ xp, caps: { dailyCap, weeklyCap, gameXpToday, gameXpThisWeek, remainingToday, remainingThisWeek } }` |
| POST | `/api/v1/game/xp` | `{ gameId, correctAnswers, totalQuestions? }` | `{ awarded, earned, duplicate, capped, xp, caps }` |

`gameId` is unique per game. The same `gameId` from the same key is stored once (a unique index on
`game_xp_awards`). Sending it again answers `duplicate: true` and changes nothing, and two requests
at the same moment cannot both count. The student's `displayName` is their public RL username, never
their private name or email.

## 4. XP rules

XP for one game = `xpPerGame + xpPerCorrectAnswer × correctAnswers`, at most `maxXpPerGame`. It is
then limited by `dailyCap` and `weeklyCap` of game XP (UTC days; weeks start Monday, as on the
leaderboards). Defaults are 5 / 2 / 50 / 100 / 400. Only admins change them; RL applies them, and
the game only reports how the student did.

**Game XP counts in the student's main RL XP.** It is kept as a ledger in `core/xp`
(`GameXpAward`) and added wherever XP is totalled:

- the Skill Quest summary (the navbar total)
- both leaderboards, all-time and this week
- the parent hub
- the rewards centre

## 5. Test accounts

**Create test student** makes a student (`game-test-…@test.resourcefullearning.invalid`, already
verified) and shows the password once. Test students are flagged `isTestAccount`, never appear on a
leaderboard, and are deleted with their game XP in one click. The endpoint only ever deletes a test
account, never a real student.

## 6. Sign-up link

Guests are sent to `signupUrl`, or RL's own `/signup?from=game` when it is empty.

## Server

`server/src/modules/game-integration`:
- `model.ts`: `GameSettings`, `GameAuthCode` (TTL index), `GameDeveloper`.
- `service.ts` and `index.ts` (routes). `core/xp`: `GameXpAward`, `gameXpByUser`, `gameXpOf`.
- The legacy API-key admin accepts the new `game` scope.

## Client

`client/src/features/game-integration`:
- `GameIntegrationPanel`, placed on the API Keys page by `App.tsx`.
- `GameDeveloperPage` (`/game-developer`).
- `GameAuthorizePage` (`/game/authorize`).
