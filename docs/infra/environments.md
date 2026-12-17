# Environments and variables

Three environments: **local** (Docker Compose dev file set, or bare processes beside it), **staging** (VPS, prod file set, `dev` branch), **production** (VPS, prod file set, tagged releases). Values live only in `.env` files on the machine (never in git; `*.env.example` documents names).

**One file.** The root `.env` (from `.env.example`) is the only configuration file: compose reads it (interpolation and, through `env_file`, into the client, server and engine containers) and the bare processes read the same file (server `loadDotenv`, engine `ENV_FILES`, Vite `envDir`). There are no `server/.env`, `engine/.env` or `client/.env`. Compose adds only in-network wiring on top (`DATABASE_URL`, `REDIS_URL`, `ENGINE_BASE_URL`, ports). See `docs/infra/docker.md`.

## Root `.env`

| Variable | Used by | Purpose |
|----------|---------|---------|
| `COMPOSE_PROJECT_NAME`, `COMPOSE_FILE`, `COMPOSE_PATH_SEPARATOR` | compose | `rl_` prefix for containers/volumes/network; which compose files are read |
| `NODE_ENV`, `ENGINE_ENV`, `CLIENT_URI` | server, engine | mode; browser origin for CORS |
| `CLIENT_PORT`, `SERVER_PORT`, `ENGINE_PORT`, `POSTGRES_PORT`, `REDIS_PORT` | compose | host ports (dev); `CLIENT_PORT` is the loopback port the host nginx proxies to in prod |
| `MONGODB_URI` | server | MongoDB connection string — URL-based, no container |
| `POSTGRES_USER/PASSWORD/DB` | postgres, engine | PostgreSQL (pgvector) container credentials |
| `DATABASE_URL`, `REDIS_URL`, `ENGINE_BASE_URL` | bare server / engine | localhost addresses of the compose databases and engine; compose overrides them inside containers |
| `ENGINE_SERVICE_SECRET` | server, engine | shared secret for server → engine calls |
| `JWT_SECRET` | server | session secret (until the Sprint 2 access/refresh pair) |
| `FEATURES_ENABLED` | server, engine | comma-separated feature keys |
| `EXAM_PLAN_ACCESS` | server | who My Exam Planner is open to: `everyone` (default) or `exam-years` |
| `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL_GENERATE` / `_VALIDATE` / `_EMBED`, `GEMINI_THINKING_BUDGET` | engine | LLM (`docs/engine/README.md`); dev/test `gemini-2.5-flash`, production flash tier per ADR-0006 |
| `RESOURCEHUB_API_URL`, `RESOURCEHUB_API_KEY`, `SYNC_ENABLED`, `SYNC_START_DELAY_MINUTES`, `CURRICULUM_SYNC_HOURS`, `RESOURCE_SYNC_HOURS` | engine | Resource Hub access, the curriculum mirror and the resource index schedule |
| `IMAGE_TAG` | compose (prod) | tag for the locally built images |

## Server variables (all in the root `.env`)

| Variable | Purpose |
|----------|---------|
| `PORT`, `NODE_ENV`, `CLIENT_URI` | listener, mode, CORS/redirect origin |
| `MONGODB_URI` | connection string (normally in the root `.env`) |
| `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL` | session (Sprint 2); `JWT_SECRET` remains until then |
| `ENGINE_BASE_URL`, `ENGINE_SERVICE_SECRET` | engine gateway |
| `REDIS_URL` | rate limits, cache, denylist |
| `STRIPE_*` | billing (optional until Stripe is wired; leave unset) |
| `EMAIL_ENABLED`, `EMAIL_FROM`, `SMTP_*` | verification/reset emails |
| `GOOGLE_CLIENT_ID/SECRET`, `OAUTH_REDIRECT_BASE_URL` | Google sign-in |
| `FEATURES_ENABLED` | comma-separated feature keys (empty = defaults; set value is an allowlist) |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | required for `npm run bootstrap` (creates admin only if missing) |
| `BOOTSTRAP_OWNER_EMAIL`, `BOOTSTRAP_OWNER_PASSWORD` | optional owner account for `npm run bootstrap` |

## Client variables (all in the root `.env`; Vite's `envDir` is the repo root)

Only `VITE_*` values reach the browser; they are public. `VITE_APP_API_URL` (build-time API base), `VITE_APP_DEV_API_URL`, `VITE_USE_REMOTE_API`.

## Engine variables (all in the root `.env`)

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | `postgresql+asyncpg://…` (compose sets it to the `postgres` container) |
| `REDIS_URL` | jobs/cache |
| `ENGINE_SERVICE_SECRET` | must equal the server's |
| `LLM_PROVIDER` (`auto` / `gemini` / `fake`), `GEMINI_API_KEY`, `GEMINI_MODEL_*`, `GEMINI_THINKING_BUDGET`, `LLM_TIMEOUT_SECONDS`, `LLM_MAX_RETRIES`, `LLM_PRICES` | LLM (`docs/engine/README.md`) |
| `RESOURCEHUB_API_URL`, `RESOURCEHUB_API_KEY`, `SYNC_ENABLED`, `SYNC_START_DELAY_MINUTES`, `CURRICULUM_SYNC_HOURS`, `HUB_TIMEOUT_SECONDS`, `HUB_MAX_RETRIES`, `HUB_CONCURRENCY`, `RESOURCE_SYNC_HOURS` | hub sync (`docs/engine/README.md`) |
| `RAG_TOP_K`, `RAG_MIN_SIMILARITY`, `RAG_CHUNK_SIZE`, `RAG_CHUNK_OVERLAP` | retrieval |
| `TOOL_REPAIR_MAX_ROUNDS`, `TOOL_MAX_OUTPUT_TOKENS`, `DAILY_TOKEN_BUDGET_PER_USER` | pipeline limits |
| `MEDIA_DIR` | rendered PDFs / downloaded files |
| `LOG_LEVEL`, `METRICS_ENABLED` | observability |

## Rules

- Config modules validate all variables at boot (`zod` on the server, `pydantic-settings` on the engine) and refuse to start with missing or default-looking secrets in `NODE_ENV=production`.
- Rotating a secret: update the `.env` on the host, restart the affected services, revoke the old value at the provider. Record the rotation date in the ops log (no values).

## Rotation log

Dates only — never values.

| Date | Action |
|------|--------|
| 2026-09-11 | Removed `server/.env` and `client/.env` from git tracking and rewrote history so those paths are gone from `master`, `dev`, and remaining remote branches. |
| 2026-09-11 | Rotated `JWT_SECRET` (value not recorded). Stripe is not in use yet; Stripe variables were removed from local `.env` and billing routes return 503 until keys are added later. MongoDB rotation still required on the production host. |
