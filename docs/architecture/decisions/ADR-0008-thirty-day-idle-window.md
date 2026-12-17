# ADR-0008 — A 30-day idle window, and the legacy cookie renewed on refresh

**Status:** Accepted · **Date:** 2026-12-12 · **Amends:** [ADR-0007](ADR-0007-session-rules.md) (idle window only) · **Issue:** #1275

## Context

ADR-0007 shortened the idle window (`REFRESH_TOKEN_TTL`) from 30 days to 3. Since then, parents report that they and their children keep getting signed out, and that children can't get back in on their own. That is now the main usability complaint, and families leave because of it. A child who revises at weekends, or a parent who checks in once a week, is outside a 3-day window every time.

A second cause was in the code. The legacy `student_token` cookie (7 days), which routes not yet migrated to the unified session still read, was set at login and never renewed. So even an account in daily use was signed out of those routes after a week.

## Decision

- `REFRESH_TOKEN_TTL` defaults to `30d` again. It still slides on every rotation, so an account used at least once a month stays signed in.
- `POST /api/auth/refresh` renews `student_token`, and `admin_token` for `platform_admin`, the same way login sets them. The legacy cookies now last as long as the session.
- `SESSION_MAX_LIFETIME` (90 days from login) and `SESSION_SINGLE_DEVICE` are **unchanged**. Both still sign people out without them logging out. Relaxing either is a separate decision, because ADR-0007 sets them to protect against account sharing.

## Consequences

- A lost or stolen device stays signed in for up to 30 days of non-use, rather than 3. The 90-day cap still applies.
- Environments that copied `.env.example` carry `REFRESH_TOKEN_TTL=3d` explicitly. The root `.env` must be changed to `30d` on every environment for this to take effect.

## Alternatives considered

- **Keep 3 days and rely on the reason-carrying 401.** It explains the sign-out but doesn't prevent it, and the complaint is the sign-out itself.
- **Turn off the single-device rule as well.** It would fix the "parent's phone signs the child out of the iPad" case, but it reverses ADR-0007's main decision, so it is left for the product owner.
