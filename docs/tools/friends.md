# Friends (`friends`)

Student identity and approved friendships. Feature lives at `server/src/modules/friends` and the profile Friends hub (`client/src/features/profile`). Not a gated tool — every student account gets an identity.

## Four identifiers

| Identifier | Where | Public? |
|------------|--------|---------|
| Real name | `User.name` | No. Account management and authorised parents/admins only. |
| Display name | `User.displayName` (unique, case-insensitive `displayNameKey`) | Yes. Leaderboards, friend lists, profile greeting. |
| Friend code | `User.friendCode` (`RL-` + 6 chars) | Owner only, until they share it. |
| Internal id | `User._id` | Never in friend search or public social payloads. Used as the foreign key for every relationship. |

Display names are 3–20 characters `[A-Za-z][A-Za-z0-9_]{2,19}`. Friend codes are minted with `crypto.randomInt`, stored uniquely, and regenerable (the previous code stops matching).

## HTTP

All routes require a session. Student routes also require `role: student`.

| Method & path | Body / query | Response |
|---------------|--------------|----------|
| `GET /api/friends` | — | Graph: `me`, `friends`, `incoming`, `outgoing` (display names + avatars; relationship ids, not user ids) |
| `GET /api/friends/me` | — | `{ displayName, friendCode, friendRequestsEnabled }` |
| `GET /api/friends/lookup?q=` | username or `RL-` code | `{ displayName, avatarUrl }` or `404 FRIENDS_UNAVAILABLE` |
| `POST /api/friends/requests` | `{ query }` | `{ status, peer }` |
| `POST /api/friends/requests/:id/accept` | — | `{ status: "accepted", peer }` |
| `POST /api/friends/requests/:id/decline` | — | `{ status: "declined" }` |
| `DELETE /api/friends/:id` | friendship id | `{ status: "removed" }` |
| `POST /api/friends/:id/block` | friendship id or username/code | `{ status: "blocked" }` |
| `POST /api/friends/code/regenerate` | — | `{ friendCode }` |
| `PATCH /api/friends/profile` | `{ displayName }` | `{ displayName }` |
| `PATCH /api/friends/privacy` | `{ friendRequestsEnabled }` | `{ friendRequestsEnabled }` |
| `GET /api/friends/child/:id` | parent session | Child's friends as display names only |

Lookup and send-request are rate-limited (30 / 10 per minute per user). Error messages do not reveal emails, real names or whether a blocked account exists.

`POST /api/auth/register` accepts optional `displayName` for students and always mints a friend code. Parent-created children get the same identity. `PATCH /api/parent/children/:id` `{ allowFriendRequests }` writes through to `User.friendRequestsEnabled`.

## Data

- `friend_requests` — `senderId`, `recipientId`, `status` (`pending` / `accepted` / `declined`); unique pending pair.
- `friendships` — one canonical pair (`userLowId` < `userHighId`).
- `friend_blocks` — unique `blockerId` + `blockedId`.

Blocked students cannot send further requests either way. Friendship is always keyed by user id, never by username or friend code.
