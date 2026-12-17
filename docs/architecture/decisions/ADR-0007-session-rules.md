# ADR-0007 — Session rules: one active session, a 3-day idle window, a 90-day cap

**Status:** Accepted · **Date:** 2026-10-27 · **Amends:** [ADR-0004](ADR-0004-unified-auth-rbac.md) (session lifetime only) · **Amended by:** [ADR-0008](ADR-0008-thirty-day-idle-window.md) (idle window back to 30 days)

## Context

ADR-0004 set the session shape and gave the refresh token 30 days, sliding on every rotation. Two things have changed since.

First, the platform is about to pay people per sign-up (the affiliate programme) and to expose the generation tools over a public API. Both turn a shared account from a support curiosity into a way to take money off us: one subscription passed around a class, a staffroom or an affiliate's buyers earns one subscription's revenue while consuming many subscriptions' Gemini spend. Nothing in the current model stops it — `revokeAllForUser()` exists but is wired only to "log out everywhere".

Second, a 30-day sliding window means an account in regular use never expires at all. That is the right trade for convenience and the wrong one for a lost or stolen device, because there is no point at which holding the cookie stops being enough.

## Decision

Three rules, all configurable, with these defaults:

| Rule | Setting | Default |
|------|---------|---------|
| One live session per account | `SESSION_SINGLE_DEVICE` | `true` |
| …except for these roles | `SESSION_SINGLE_DEVICE_EXEMPT_ROLES` | `platform_admin` |
| Idle window, slides on every rotation | `REFRESH_TOKEN_TTL` | `3d` (was `30d`) |
| Absolute cap, measured from the login | `SESSION_MAX_LIFETIME` | `90d` (`0` = uncapped) |

- **Signing in ends the account's other sessions.** `startSession()` revokes every live family for that user before issuing the new one. The evicted device's access token stops working at once, because its family is on the denylist, and its next refresh is refused.
- **The reason travels with the 401.** `another-device`, `idle`, `max-lifetime`, `reuse` and `logout` each map to a distinct error code and message, so the client can say what happened rather than bouncing to the login page in silence. A silent bounce reads as a bug and generates the support mail that makes people distrust the product.
- **Eviction is not theft.** A refresh token that was *rotated* and comes back is a replay, and still revokes the family. A token that was *revoked* — by a logout, or by another device signing in — is not, and is not logged as a reuse. Conflating the two would raise a security warning on every second sign-in and bury the one that matters.
- **The cap is measured from the login**, held in a new `familyStartedAt` on the session row and copied forward unchanged by every rotation. `createdAt` and `expiresAt` both move when the token rotates, so neither can express "no longer than this since you actually signed in".
- **Switching into a child account from the Parent Hub follows the same rule**, because it is a sign-in to that child's account. A path that ignored the rule would be a way around it.
- **`platform_admin` is exempt from the single-session rule by default**, because the team shares the admin console and would otherwise spend the day evicting each other.

## Consequences

- A parent signing in on their phone signs the child out of the iPad. That is the intended behaviour, and it is why the reason-carrying 401 is part of this decision rather than a nicety.
- Deployments that copied `.env.example` carry `REFRESH_TOKEN_TTL=30d` explicitly, so the new default does **not** reach them on its own. The variable has to be changed in the root `.env` on every environment, and `SESSION_MAX_LIFETIME` added.
- Session rows written before this ADR have no `familyStartedAt` and fall back to `createdAt`, which is the last rotation rather than the login. Those sessions therefore get up to 90 days from the deploy rather than from their true start. Failing generously is the right way round for the one deploy that introduces a cap.
- Tests that need two concurrent sessions have to build an app with the rule off, which the server suite now does for the logout tests.
- Redis stays required: the denylist is what makes an eviction take effect inside the access token's 15 minutes.

## Alternatives considered

- **A concurrent-device count of two or three rather than one.** Friendlier, and it still permits exactly the sharing we are trying to price correctly. Rejected for now, and reachable later through the same settings without a data change.
- **An idle timeout with no absolute cap.** Simpler, and what was originally asked for. Rejected because a sliding window alone means a stolen laptop stays signed in indefinitely; the cap is the only thing that ever ends it.
- **Revoking on the next refresh instead of at sign-in.** Would leave the displaced device working for up to 15 minutes. Rejected: the point of the rule is that the account cannot be in two places.
