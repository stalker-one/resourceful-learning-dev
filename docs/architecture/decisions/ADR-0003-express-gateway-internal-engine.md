# ADR-0003 — Express is the public gateway; the engine is internal

**Status:** Accepted · **Date:** 2026-09-11

## Context
Two backends exist: the Express server (auth, data, billing) and the new Python engine (AI). The browser must reach AI features with low latency and streaming, and authorisation must not be duplicated.

## Decision
- The **browser talks only to the Express server** (`/api/*`).
- The **engine is reachable only on the internal Docker network** and authenticates callers with a shared `x-service-secret`. The server forwards a signed user context (id, role, school) for scoping and quotas.
- Long-running generation is relayed as **Server-Sent Events** from engine → server → client; job records live on the server so the UI can resume after a refresh.
- Timeouts, retries and circuit breaking live in the server's `engineGateway`.

## Consequences
- Single place for auth, rate limiting, quotas and audit; the engine stays simple and never handles cookies or JWTs.
- Slight added hop for streaming (negligible on the same host).
- The engine can still be tested in isolation with the service secret.

## Alternatives considered
- Browser → engine directly with JWT validation in the engine — rejected: duplicated auth logic, wider attack surface.
- Making FastAPI the only backend — rejected: rewrites a working product for no user-facing gain.
