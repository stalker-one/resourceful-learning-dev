# ADR-0002 — Resource Hub is the only curriculum source for new tools

**Status:** Accepted · **Date:** 2026-09-11

## Context
The Resource Hub (`hub.resourcefullearning.co.uk/api`, Bearer API key) holds the canonical UK curriculum: key stages, year groups, subjects, units, topics, and per-topic slides/resources. The existing Skill Quest feature has its own admin-managed curriculum tree in MongoDB that is live and populated.

## Decision
- **Skill Quest keeps** its admin Content Manager and MongoDB tree unchanged.
- **All new tools and features** (Worksheet Builder, My Exam Plan, Test Me in 5, games, personalisation, AI Tutor) take curriculum data **only** from the Resource Hub, via a local mirror in PostgreSQL maintained by the engine's scheduled sync (idempotent upsert by hub id, prune vanished rows, availability edges per key stage/year group). Slides and file resources are extracted, chunked and embedded for retrieval.
- No new curriculum tables in MongoDB; no hardcoded subject/year lists in code.
- A future ADR may migrate Skill Quest onto the mirror once a mapping between the two trees is established.

## Consequences
- Tools are curriculum-accurate by construction and stay current without admin effort.
- The hub API key and sync schedule become production dependencies (health checks, alerts on sync failure, last-synced timestamps in the UI).
- The engine exposes `/curriculum/*` read endpoints; the server proxies them for the client.

## Alternatives considered
- Extending the admin Content Manager to cover all key stages — rejected: duplicates the hub, high manual cost, drift.
- Calling the hub live at request time — rejected: latency, rate limits, coupling to hub uptime.
