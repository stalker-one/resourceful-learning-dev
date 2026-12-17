# ADR-0006 — Gemini via a provider abstraction; generate → validate → repair

**Status:** Accepted · **Date:** 2026-09-11

## Context
All AI features use Google Gemini (paid key). Generated educational content must be curriculum-aligned and correct (a wrong maths answer destroys trust), while token cost must stay predictable across many tools.

## Decision
- A single **LLM provider abstraction** in the engine (`app/core/llm`) wraps the Gemini SDK: model selection per purpose and environment (`GEMINI_MODEL_GENERATE`, `GEMINI_MODEL_VALIDATE`, `GEMINI_MODEL_EMBED`), structured output via JSON schema, retries with backoff, token accounting, and cost logging. Models are configuration, never hardcoded: development/testing uses `gemini-2.5-flash`; production uses the newer flash tier specified by the product owner (currently `gemini-3.5-flash`, to be confirmed against availability at release); embeddings use `gemini-embedding-001` (768-d).
- Every tool runs the same **pipeline**: cache lookup (content hash of normalised input + prompt version) → context build from the hub mirror/RAG → **generate** (structured draft) → **validate** (schema, curriculum alignment, deterministic checks such as symbolic/numeric maths verification and duplicate detection, difficulty spread, an LLM critic pass) → **repair** (bounded loop fixing only flagged items) → persist → return. Output that still fails validation after the repair budget is rejected with a clear error and never shown raw.
- **Token optimisation**: per-tool and per-user budgets, compact context (only the slides/objectives for the selected topic), prompt versioning with caching, batch generation where possible, and a cost dashboard.
- Prompts are versioned files under each tool's `prompts/` with tests; user-provided text is always passed as data, never concatenated as instructions.

## Consequences
- Switching or adding providers (or a fine-tuned model) touches one module.
- Validation adds latency; progress is streamed so the UI stays responsive.
- Every generation is reproducible from its cache key and prompt version, which makes mistake reports actionable.
