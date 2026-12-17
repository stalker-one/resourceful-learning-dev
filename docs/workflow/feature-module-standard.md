# Feature module standard — every feature is standalone

A **feature** is a product capability a user can name: Worksheet Builder, My Exam Plan, Test Me in 5, Revision Roulette, Mistake Bank, Quiz Battle, … Each feature is a **vertical slice** that exists in up to three services and can be **enabled, disabled, or deleted without touching any other feature**.

```
client/src/features/<feature>/      UI slice          registered in client/src/features/registry.ts
server/src/modules/<feature>/       API + data slice  registered in server/src/modules/index.ts
engine/app/tools/<feature>/         AI slice          registered in engine/app/tools/registry.py
docs/tools/<feature>.md             the spec
```

Feature keys are kebab-case and identical across all layers (`worksheet-builder`, `exam-plan`, `test-me`, `revision-roulette`, `word-quest`, `daily-challenge`, `mistake-bank`, `revise-now`, `flashcards`, `quiz-battle`, `parent-brief`, `ai-tutor`).

## Rules

1. **No cross-feature imports.** A feature may import from its own folder and from the shared layers only (`client/src/core`, `client/src/ui`, `server/src/core`, `engine/app/core`, `engine/app/hub`, `engine/app/rag`). If two features need the same thing, it moves to a shared layer (with a small PR of its own).
2. **Communicate through core, not directly.** Cross-feature effects (e.g. Test Me results feeding the Mistake Bank) go through a core service or a domain event (`learningProfile.recordAttempt(...)`, `events.emit('attempt.recorded', …)`). The producer must not know the consumer exists.
3. **Feature flag.** Every feature has a key in the feature registry and is gated by a flag (`FEATURES_ENABLED` env on the server → `GET /api/features` → client registry). A disabled feature: no routes mounted, no nav entry, no scheduler jobs.
4. **Own data.** Server models/collections and engine tables are prefixed with the feature key (`worksheet_*`, `exam_plan_*`). Shared entities (User, School, LearningProfile, curriculum mirror) live in core.
5. **Own tests, own docs.** `__tests__/` (client), `*.test.ts` (server), `tests/` (engine) inside the feature folder; `docs/tools/<feature>.md` kept current.
6. **Own errors and telemetry.** Errors use the core error types with the feature key as `code` prefix (`WORKSHEET_GENERATION_FAILED`); metrics are tagged `feature=<key>`.
7. **Deleting a feature** = deleting its three folders, its registry lines, its flag, and its docs page. If anything else breaks, the standard was violated.

## Client layout (`client/src/features/<feature>/`)

```
index.ts            exports { routes, navItems, featureKey } — the only thing the registry imports
pages/              route-level screens (lazy-loaded)
components/         feature-specific components (+ *.module.css next to each)
hooks/              data + state hooks (react-query or plain fetch via core/api)
api.ts              typed client for this feature's endpoints (built on core/api)
types.ts            request/response and view types (mirrors server zod schemas)
mock/               MSW handlers + fixtures so the UI runs without the server/engine
__tests__/          Vitest + RTL
```

Registry (`client/src/features/registry.ts`) collects `index.ts` exports, filters by enabled flags from `GET /api/features`, and produces the router config and navigation. Shared UI primitives live in `client/src/ui/` (design system) and never contain feature logic.

## Server layout (`server/src/modules/<feature>/`)

```
index.ts            registerModule(app, ctx): mounts router at /api/<feature>, registers jobs/events
routes.ts           express.Router — thin: validate → authorize → call service → respond
schemas.ts          zod request/response schemas (exported for OpenAPI + client types)
service.ts          business logic; talks to models, core services, engine gateway
models/             mongoose models prefixed with the feature key
policies.ts         who may do what (role + ownership checks used by routes)
events.ts           domain events emitted/handled by this module
*.test.ts           Vitest + supertest
```

`server/src/core/` provides: config (validated env), logger, error types + handler, auth (session, RBAC), `engineGateway` (HTTP + SSE to the engine), `learningProfile`, `features` (flags), `db`, `mailer`, `cache`.

## Engine layout (`engine/app/tools/<feature>/`)

Create it with `python -m app.scaffold tool <key>` (from `engine/`): the package below is generated,
formatted, and passes ruff/mypy/pytest as is — fill in the `TODO`s. The folder name is the key
(`worksheet-builder` → `worksheet_builder`); the registry refuses a `TOOL.key` that does not match
its folder, which is what keeps keys unique.

```
__init__.py         exposes TOOL: ToolSpec(key, version, router, description)
schemas.py          Pydantic request / draft / result models (camelCase on the wire)
prompts.py          NAME + VERSION + system/user prompt builders (bump VERSION on wording changes)
context.py          builds the curriculum context for this tool from the hub mirror (app.hub)
generator.py        the structured LLM call producing a draft
validator.py        deterministic checks → list of findings (LLM critic arrives with #46)
repair.py           one bounded fix round driven by the findings
service.py          orchestration: context → generate → validate → repair → result (#46 pipeline)
router.py           FastAPI router mounted at /tools/<key>: GET /info, POST /generate
tests/              the tool's own tests (run against the fake provider)
models.py           SQLAlchemy tables prefixed <key>_ (optional)
tests/              pytest with the LLM mocked (recorded fixtures)
```

`engine/app/core/` provides: settings, db/session, llm provider (Gemini) + structured output, token budget + cost accounting, cache, jobs, logging/metrics, safety filters. `engine/app/hub/` owns the Resource Hub client, mirror models and sync jobs. `engine/app/rag/` owns extraction, chunking, embeddings and retrieval. Tools never call the hub API directly — they read the mirror.

## Checklist when adding a feature

- [ ] Spec written/updated in `docs/tools/<feature>.md`
- [ ] Feature key added to the three registries and the flag list
- [ ] Folders scaffolded per the layouts above; nothing imports from another feature
- [ ] Contracts: zod schemas ↔ Pydantic models agree (shared JSON examples in `docs/tools/<feature>.md`)
- [ ] Tests in all touched layers; MSW mocks for the UI
- [ ] Nav entry, empty/loading/error states, and "coming soon" state when the flag is off
