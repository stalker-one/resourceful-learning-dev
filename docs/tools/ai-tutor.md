# AI Tutor (chat)

Feature key: `ai-tutor`. Phase 5 (Sprint 11, after the tools).

## Scope
- **Tutor chat** scoped to the learner's key stage/year and a chosen subject/topic; answers grounded in Resource Hub slides via RAG (citations to slide/resource), streamed over SSE; conversation memory per thread; safety guardrails (age-appropriate, no homework-answer dumping without working, refuses off-topic misuse).
- **I Don't Get It** — one-tap re-explanation of the current topic *another way* (analogy → visual description → example → mini check question); available from any topic page and from tool results.
- **Ask My Notes** — upload notes (PDF/image/text) → extracted, chunked, embedded privately per user → chat restricted to those notes.
- **One Topic, Five Ways** and **Teach the Character** are follow-ups on the same infrastructure.

## Architecture
Engine `tools/ai_tutor/` with a streaming router (`POST /tools/ai-tutor/threads/:id/messages` → SSE), tool-use limited to retrieval and check-question generation; per-user private document store (`ai_tutor_documents`, pgvector, row-level scoping); token budgets per thread and per day; transcript retention policy and parental visibility per school settings. Server module persists threads/messages metadata and relays streams.

## Acceptance
Answers cite hub content when used; p95 first token < 2 s; guardrail test corpus passes; per-user notes never leak across users (tested); usage visible in parent/teacher views according to permissions.
