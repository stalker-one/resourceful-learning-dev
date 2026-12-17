# System overview

Resourceful Learning is a UK-curriculum EdTech platform: Skill Quest learning paths, study packs, past papers, subscriptions, an admin CMS, and — the focus of the current roadmap — a suite of AI-powered tools and games (Worksheet Builder, My Exam Plan, Test Me in 5, Revision Roulette, Word Quest, Mistake Bank, Quiz Battle, …).

## Services

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Browser — client/  React 18 + TypeScript, Vite, Tailwind + CSS Modules      │
│  features/<f> slices · ui/ design system · core/ api, auth, feature flags    │
└───────────────┬─────────────────────────────────────────────────────────────┘
                │ HTTPS  /api/*   cookies: rl_access (15 min) + rl_refresh (30 d, rotating)
┌───────────────▼─────────────────────────────────────────────────────────────┐
│  server/  Express + TypeScript — the only public API                         │
│  core: auth · RBAC · schools · billing (Stripe) · learning profile · flags   │
│  modules/<f>: one per feature (worksheets, exam-plan, lesson-studio, …)     │
│  engineGateway: service-secret HTTP + SSE relay to the engine               │
└──────┬──────────────────────────────┬──────────────────────────┬────────────┘
       │ MongoDB                      │ Redis                    │ internal network only
       │ users, schools, Skill Quest, │ rate limits, cache,      │ x-service-secret
       │ packs, papers, subscriptions,│ sessions, queues         │
       │ learning profile, tool jobs  │                          │
       │                              │            ┌─────────────▼────────────────────────────────┐
       │                              │            │  engine/  FastAPI, Python 3.12                │
       │                              │            │  tools/<f>: generate → validate → repair       │
       │                              │            │  core: Gemini provider, budgets, cache, jobs   │
       │                              │            │  hub/: Resource Hub client + scheduled sync    │
       │                              │            │  rag/: extraction, chunking, embeddings, search│
       │                              │            └───────┬───────────────────────┬───────────────┘
       │                              │                    │ PostgreSQL 17 + pgvector│ HTTPS (Bearer key)
       │                              │                    │ curriculum mirror,      ▼
       │                              │                    │ chunks/embeddings,   Resource Hub API
       │                              │                    │ generation cache     hub.resourcefullearning.co.uk
```

| Service | Responsibility | Talks to |
|---------|----------------|----------|
| **client** | All UI. Feature slices, design system, auth state, feature flags. | server only |
| **server** | Public API gateway. Authentication, sessions, RBAC, schools/tenancy, billing, Skill Quest and legacy content, One Learning Profile, persistence of tool outputs, relaying generation requests to the engine (SSE). | MongoDB, Redis, engine |
| **engine** | Everything AI: tool modules, Gemini provider abstraction, structured generation with validation and repair, token/cost control, caching, Resource Hub mirror + sync scheduler, RAG over hub slides. Never exposed publicly. | PostgreSQL/pgvector, Redis, Resource Hub, Gemini |

## Data ownership

| Store | Owner | Holds |
|-------|-------|-------|
| **MongoDB** | server | Users, schools, sessions, subscriptions, Skill Quest curriculum + progress, packs, past papers, learning profile (XP, streaks, mistakes, plans, mastery), tool artefacts metadata (e.g. saved worksheets, exam plans) |
| **PostgreSQL + pgvector** | engine | Resource Hub mirror (`rh_*`: key stages, year groups, subjects, units, topics, availability, resources), document chunks + embeddings, generation cache, prompt/version metadata, engine job records, per-tool tables |
| **Redis** | shared | Rate limiting, short-lived cache, refresh-token denylist, job queues |
| **Object storage / uploads** | server (today: local disk) | Uploaded media, rendered PDFs (moves to S3-compatible storage in Sprint 10) |

Decision context: [ADR-0001](decisions/ADR-0001-database-split.md).

## Curriculum: two sources, one rule

- **Skill Quest (existing)** keeps its admin-managed tree in MongoDB (`KeyStage → Grade → SchoolSubject → Unit → Topic`).
- **Every new tool** uses the **Resource Hub** as the only source of truth: the engine mirrors key stages → year groups → subjects → units → topics (+ slides/resources) into PostgreSQL on a schedule and exposes a read API. The server proxies curriculum reads for the UI. See [ADR-0002](decisions/ADR-0002-resource-hub-source-of-truth.md).

## Request flow for an AI tool (example: Worksheet Builder)

1. Client `POST /api/worksheets` with the wizard payload → server validates (zod), checks role/quota, creates a `worksheet` record (`status: queued`), calls the engine `POST /tools/worksheet-builder/generate` with `x-service-secret`.
2. Engine: cache lookup by content hash → build context from the hub mirror (topic, objectives, relevant slide chunks) → generate structured draft (Gemini, JSON schema) → validate (schema, curriculum alignment, maths verification, duplicates, difficulty spread, LLM critic) → bounded repair → persist → stream progress events.
3. Server relays progress over SSE (`GET /api/worksheets/:id/events`), stores the final artefact, renders/downloads the PDF, records the activity in the learning profile.
4. Client shows live progress, then the preview with answer sheet and download actions.

## Cross-cutting concerns

- **Auth & RBAC**: [roles-and-permissions.md](roles-and-permissions.md), [ADR-0004](decisions/ADR-0004-unified-auth-rbac.md).
- **Feature flags**: server env → `GET /api/features` → client registry; engine reads the same list to mount tool routers.
- **Observability**: structured JSON logs with `requestId` propagated server → engine; Prometheus metrics on both; error tracking hook (Sentry-compatible) optional.
- **Security**: helmet/CSP, rate limits (Redis), CSRF double-submit for cookie sessions, upload validation, service secret between server and engine, gitleaks + audits in CI, threat model in Sprint 8.
- **Runtime**: Docker Compose for local, staging and the production VPS ([infra/docker.md](../infra/docker.md)).
