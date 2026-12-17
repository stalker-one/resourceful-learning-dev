# ADR-0004 — One session model with refresh tokens and RBAC + schools

**Status:** Accepted · **Date:** 2026-09-11 · **Amended by:** [ADR-0007](ADR-0007-session-rules.md) (session lifetime and one-session rule)

## Context
Today two cookies exist (`student_token`, `admin_token`) with 7-day JWTs, a fallback default secret, no refresh, no tenancy, and roles limited to student/teacher/parent/admin. The product needs platform administrators, school administrators, teachers, parents and students, each scoped to a school.

## Decision
- One session for every role: short-lived access JWT (`rl_access`, 15 min) + opaque rotating refresh token (`rl_refresh`, 30 days; reuse detection revokes the token family; denylist in Redis). Cookies are `httpOnly; Secure; SameSite=Lax`.
- Roles: `platform_admin`, `school_admin`, `teacher`, `parent`, `student`. Permissions are `resource:action` strings; `requireAuth` + `requirePermission` middleware; tenancy enforced in services via `schoolId` and link tables.
- `School` entity with a seeded default school for individual sign-ups; school sign-up creates a school and its `school_admin`.
- Email verification and password reset; Google OAuth as an additional provider. Login is blocked until the email is verified.
- Legacy accounts migrate: `admin` → `platform_admin`; `isOwner` → platform_admin flag; others attach to the default school.

## Consequences
- Client auth code is rewritten once (single `useAuth`); admin pages drop their separate login flow.
- Requires Redis in every environment.
- Session tests become mandatory (rotation, reuse detection, role matrix).

## Alternatives considered
- Keep two cookies and bolt on roles — rejected: doubles every auth path and keeps the confusing split.
- Third-party auth provider (Auth0/Clerk) — rejected for now: cost and data-residency questions; the provider abstraction leaves the door open.
