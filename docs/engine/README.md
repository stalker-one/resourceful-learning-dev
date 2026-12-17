# AI engine guide (`engine/`)

FastAPI service (Python 3.12) that owns everything AI: tool modules, the Gemini provider abstraction, the generate → validate → repair pipeline, token/cost control, caching, the Resource Hub mirror and its sync scheduler, and RAG over hub slides. It is **internal only** — the Express server is its sole caller (ADR-0003).

## Structure

```
engine/
  pyproject.toml             deps + ruff/mypy/pytest config
  Dockerfile
  alembic/                   migrations for PostgreSQL
  app/
    main.py                  FastAPI app, lifespan (db, scheduler), routers
    core/
      settings.py            pydantic-settings; all env validated at boot
      db.py                  async SQLAlchemy engine/session; pgvector types
      auth.py                x-service-secret check; parse x-user-context (signing lands with Sprint 2 auth)
      errors.py              EngineError hierarchy + handlers; every failure uses one JSON shape
      logging.py             structured JSON logs, request id propagation
      metrics.py             Prometheus counters/histograms (per tool: calls, tokens, latency, failures)
      llm/                   provider abstraction: provider.py (Protocol), gemini.py, fake.py, service.py (ledger, metrics, structured guard), budget.py, cost.py
      cache.py               generation cache (content hash + prompt version) in PostgreSQL
      jobs.py                async job runner + progress events (SSE)
      safety.py              input sanitisation, injection guards, age-appropriateness filters
      pipeline.py            generic run(tool, input): cache → context → generate → validate → repair → persist
    hub/
      client.py              Resource Hub API client (Bearer key, retries, pagination, tolerant record parsing)
      models.py              rh_keystages, rh_year_groups, rh_subjects, rh_units, rh_topics, rh_availability, rh_sync_runs, rh_resources, rh_documents, rh_document_chunks
      resources.py           resource mirror: page, download, extract, chunk (#399)
      extract.py             a reader per published format — pptx, docx, pdf, text
      sync.py                sync_curriculum(): fetch the tree, then upsert changed rows + prune vanished ones in one transaction
      scheduler.py           APScheduler: first run after boot delay, then every N hours, max_instances=1
      admin.py               POST /admin/sync?target=curriculum (202, background) · GET /admin/sync/status
      router.py              /curriculum/* read API: key stages → years → subjects → units → topics, detail, search
    rag/                     PLANNED (#43). Extraction, chunking and storage landed first in
                             hub/ above, without embeddings: a worksheet's topic is chosen from
                             a dropdown, so retrieval is an indexed lookup on topic_id and a
                             nearest-neighbour would only add a way to return the wrong lesson.
                             #43 is what is left — embeddings and similarity search for the
                             cases where there is a *query* rather than a known topic.
      embed.py               gemini-embedding-001 (768-d), batched
      retrieve.py            top-k by topic/unit scope with min similarity
    tools/
      registry.py            discovers tools/<key>/ (ToolSpec), applies feature flags, mounts routers
      worksheet_builder/     #52 — shipped: schemas, context, plan, prompts, generator, validator, repair, service, router, models, tests/ (docs/tools/worksheet-builder.md)
      test_me/               #59 — question pools in PostgreSQL (test_me_questions), SQL sampling, free-text judge, per-question stats
      lesson_studio/         LessonStudio — organise a class, goals, shape, generate + quality check, regenerate, adapt, Word layouts (document.py), school templates (templates.py: analyse, fill, render), schemes of learning (schemes.py); see docs/tools/lesson-studio.md
      exam_plan/ revision_roulette/ word_quest/ daily_challenge/ mistake_bank/ revise_now/ flashcards/ quiz_battle/ parent_brief/ ai_tutor/
    core/render/           #53 — maths.py (ziamath LaTeX → SVG), figures.py (SVG helpers), templates.py + templates/ (brand base, print.css, themes), pdf.py (WeasyPrint, PdfCache under MEDIA_DIR)
  conftest.py                shared fixtures (settings, app client, migrated database) for tests/ and every tools/<key>/tests
  tests/                     core suite, fake hub, recorded fixtures; per-tool tests live in tools/<key>/tests
```

## What exists today (Sprint 0 #8, Sprint 3 #40, #44, #41, #42)

The skeleton (`app/main.py`, `app/core/{settings,auth,errors,logging}.py`, `app/tools/registry.py`)
plus the service base from #40:

- `app/core/db.py` — `Database` (async SQLAlchemy engine + session factory over asyncpg, `ping()` for
  readiness), `Base`, `EMBEDDING_DIM = 768`; `get_session` dependency (503 `SERVICE_UNAVAILABLE`
  when no `DATABASE_URL`).
- `app/core/models.py` — base tables every tool shares: `engine_jobs`, `generation_cache`,
  `prompt_versions`, `llm_calls`. Tool tables live in `app/tools/<tool>/models.py` on the same `Base`.
- `alembic/` — async migrations from `DATABASE_URL` (`-x url=…` overrides); `0001_engine_core` creates
  the `vector` extension and the base tables. The Docker entrypoint runs `alembic upgrade head` before
  uvicorn. New migration: `alembic revision --autogenerate -m "<tool>: <change>"`, then review the file.
- `app/core/context.py` — `RequestContext(request_id, user)` from `x-request-id` / `x-user-context`;
  every JSON log line carries `request_id`, `user_id`, `role`, `school_id` automatically.
- `app/core/metrics.py` — `llm_calls_total{tool,model,status}`, `llm_tokens_total{direction}`,
  `llm_latency_seconds{tool,model}`, `tool_latency_seconds{tool,stage}`,
  `engine_requests_total{method,path,status}`, `engine_request_seconds`; one registry per app
  (`app.state.metrics`).
- `app/core/llm/` — the model layer (#44, below).
- `app/hub/` — the Resource Hub mirror: client, `rh_*` tables (migration `0002`), curriculum sync,
  scheduler, admin routes (#41) and the `/curriculum/*` read API (#42, below).
- `app/tools/registry.py` + `app/scaffold.py` — the tool module standard (#48): discovery by
  folder, folder ↔ key validation, flag-gated mounting, `GET /tools` (keys, versions, enabled;
  service secret), and `python -m app.scaffold tool <key>` generating a CI-clean tool package;
  `tests/test_tool_standard.py` enforces the no-cross-tool-import boundary.

**Still to come** in their own issues: RAG + resources sync (#43), prompts (#45), pipeline (#46),
job runner (#49), tools (#52+).

### LLM layer (`app/core/llm`, #44)

Tools never import the Gemini SDK. They take `LlmService` from the `get_llm` dependency
(`app.state.llm`; 503 `LLM_NOT_CONFIGURED` when no model is configured) and speak in
provider-neutral types:

```python
from app.core.llm import CallOptions, LlmService, Message, TokenBudget, get_llm

llm: LlmService = Depends(get_llm)
result = await llm.generate_structured(
    WorksheetDraft,                          # any pydantic model = the JSON schema
    [Message("system", prompt), Message("user", request)],
    tool="worksheet-builder",                # label on the ledger row and metrics
    purpose="generate",                      # generate | validate | critic → picks the model
    budget=TokenBudget(max_input_tokens=24_000, max_output_tokens=8_000),
    options=CallOptions(temperature=0.4, tags={"topic_id": "431"}),
)
result.value        # WorksheetDraft — validated
result.usage        # input / output / thinking tokens across all round trips
result.repairs      # 0, or 1 if the "fix the JSON" retry was needed
```

- **Purposes → models.** `generate` → `GEMINI_MODEL_GENERATE`, `validate` and `critic` →
  `GEMINI_MODEL_VALIDATE`, `embed` → `GEMINI_MODEL_EMBED`. A tool never names a model.
- **Calls.** `generate_text`, `stream_text` (yields text chunks, then the final `TextResult`),
  `generate_structured(schema, …)`, `embed(texts, task="document"|"query")` (768-d, matches
  `EMBEDDING_DIM`), `count_tokens`.
- **Structured guard.** Gemini is constrained to the schema (`response_json_schema`); the answer
  is parsed and validated with pydantic; on failure the service sends the validation errors back
  once ("fix the JSON"); if that also fails → 502 `LLM_OUTPUT_INVALID` with the errors and the
  last `finish` reason in `details`. An answer cut off at the output limit (`MAX_TOKENS`, usually
  the model looping inside one string) is not sent back: the second try is the original prompt
  again (#1208). Code fences around JSON are tolerated.
- **Budgets.** `TokenBudget.check` runs before every call on a local estimate (≈4 chars/token) and
  raises 400 `LLM_BUDGET_EXCEEDED`; `budget.fit(fixed, blocks)` trims context by whole blocks.
  The budget's `max_output_tokens` caps the call unless `CallOptions` sets its own.
  `DEFAULT_BUDGETS` per purpose apply when a tool passes none.
- **Reliability.** One timeout per call (`LLM_TIMEOUT_SECONDS`), retries with full-jitter
  exponential backoff on 429 / 5xx / network failures / timeouts (`LLM_MAX_RETRIES`), never on 4xx.
  Errors: 502 `LLM_UNAVAILABLE`, 502 `LLM_TIMEOUT`, 422 `LLM_BLOCKED` (prompt or answer withheld
  by safety settings — `details.stage` / `details.reason`).
- **Safety.** Every call sends under-18 safety settings (`UNDER_18_SAFETY` in `gemini.py`):
  sexually explicit, harassment and hate speech at `BLOCK_LOW_AND_ABOVE`, dangerous content at
  `BLOCK_MEDIUM_AND_ABOVE` so science, PSHE and history content is not refused.
- **Ledger + metrics.** Every attempt — ok, `invalid_output`, `blocked`, `timeout`, `error` — is
  one `llm_calls` row (`DatabaseRecorder`; in-memory `ListRecorder` without a database) with tokens,
  latency, `request_id`, `user_id`, `school_id` from the request context and an estimated
  `cost_usd` from the price table (`LLM_PRICES` overrides; unknown models cost 0 and log once),
  and one tick of `llm_calls_total`, `llm_tokens_total`, `llm_latency_seconds`. Thinking tokens
  count as output.
- **Configuration.** `LLM_PROVIDER=auto` (default) uses Gemini when `GEMINI_API_KEY` is set and
  reports `not_configured` otherwise; `fake` is the scripted provider (refused in production);
  `gemini` requires the key at boot. `GEMINI_THINKING_BUDGET` (blank = model default, `0` = off,
  `-1` = dynamic). `/health` shows `checks.llm` and `models.provider`.
- **Testing.** `FakeProvider` answers from a queue (`queue_text`, `queue_json`, `queue_error`,
  `queue_embedding`, `queue_fixture("<name>")` from `tests/fixtures/llm/*.json`) and records every
  call in `.calls`. `tests/test_llm_gemini.py` drives the real provider against a stubbed SDK client.
  `pytest -m live` (with `GEMINI_API_KEY`) makes real calls and prints answers as fixtures.

### Contracts already fixed by the skeleton

**Auth.** Every route except `/health` and `/metrics` requires `x-service-secret`, compared in
constant time against `ENGINE_SERVICE_SECRET`; missing, empty and wrong all return the same 401.
Routes acting for a user also require `x-user-context`: a JSON object
`{"user_id", "role", "school_id"}`, optionally base64-encoded. Use the `ServiceAuth` / `CurrentUser`
dependencies from `app.core.auth`. The registry does **not** inject auth into tool routers — each
tool declares it.

**Errors.** One shape, always:

```json
{ "error": { "code": "NOT_FOUND", "message": "…", "request_id": "…", "details": {} } }
```

`code` is stable and machine-readable (tool errors prefix it with the feature key, e.g.
`WORKSHEET_GENERATION_FAILED`); `message` is for humans. Unexpected exceptions become
`INTERNAL_ERROR` with a generic message — the traceback goes to the log, never to the caller.
Raise `EngineError` subclasses from `app.core.errors`.

**Request ids.** `x-request-id` is honoured if the caller sends it (so the server's log line and
ours share an id) and minted otherwise; it is on every response and in every log line.

**Health.** `GET /health` → `{status: ok|degraded, version, env, uptime_seconds, tools: {mounted,
disabled, broken}, checks: {db, redis, llm, hub_sync}, models: {provider, generate, validate,
embed, api_key}}`.
Each check is `ok` / `unavailable` / `not_configured` (`hub_sync` is `not_run` until #41); a
dependency that does not exist is never reported healthy. `GET /ready` → 200 only while every
configured dependency answers, 503 otherwise — the Docker healthcheck target. `GET /metrics` serves
Prometheus text (see `app/core/metrics.py`); `METRICS_ENABLED=false` turns it into a 404. None of
the three needs the service secret.

**Feature flags.** `FEATURES_ENABLED` is a comma-separated list of feature keys; `*` mounts every
discovered tool (development only). Off by default — a tool must be switched on deliberately. A
disabled tool's routes do not exist (404); they are not mounted-but-forbidden. A tool package that
fails to import is reported under `broken` in `/health` instead of crashing the engine at boot.

**Production guard.** `ENGINE_ENV=production` refuses to start if `ENGINE_SERVICE_SECRET` is empty,
placeholder-like, or shorter than 16 characters.

## Resource Hub sync (`app/hub`, #41)

**Endpoints used** (base `RESOURCEHUB_API_URL`, `Authorization: Bearer <RESOURCEHUB_API_KEY>`;
the hub also accepts `?api_key=` but we never put the key in a URL):
`v1/curriculum/keystages`, `v1/curriculum/years?keyStage=`,
`v1/curriculum/subjects?keyStage&yearGroup`, `v1/curriculum/units?subjectId&keyStage&yearGroup`,
`v1/curriculum/topics?unitId`; `v1/resources?page&limit…` through `HubClient.paginate` (#43).
**Recorded shapes** (live hub, 2026-09-19 — #165): every list is wrapped as `{"data": [...]}`.
Key stages and year groups are **plain strings** (`["KS1","KS2","KS3","KS4","KS5"]`;
`KS3` → `["Year 7","Year 8","Year 9"]`, `KS4` → `["GCSE"]`, `KS5` → `["A levels","T Levels"]`).
Subjects are `{"id", "name"}` (ids differ per key stage: KS3 `Maths` is 9, KS4 `Mathematics` is
15). Units are `{"id", "title", "unitNumber"}` and **the `keyStage`/`yearGroup` filters matter** —
without them the hub returns every unit of the subject. Topics are `{"id", "title"}` with no
objectives (titles are numbered, e.g. `"1. The common processes of all living organisms"`).
`v1/resources` answers `{"data": [...], "total", "page", "limit", "totalPages"}` with
`keyStage`, `yearGroup`, `subject`, `unitTitle`, `topicTitle`, `resourceType`, `fileUrl`,
`youtubeUrl`, `externalUrl`, `tags`, `createdAt` per record (#43). Size at recording time:
5 key stages, 12 year groups, 6 subjects, 258 units, 1 614 topics, 286 availability edges —
304 requests, ~45 s per sync at `HUB_CONCURRENCY=4`.

The client still normalises the common spellings (`id`/`_id`/`subjectId`, `name`/`title`,
`code`/`key`/`slug`, `order`/`sortOrder`/`position`, objectives as strings or `{text}` objects,
envelopes `data`/`items`/`results`/`<plural>` or a bare list; string items become
`{"code": s, "name": s}`) and stores each record's untouched object in `raw`, so a hub-side
change shows up in the mirror before it breaks anything. `pytest -m live tests/test_hub_live.py -s`
re-records the shapes. **Safety guard:** a fetch that yields no key stages, no subjects or no
topics is refused (`HUB_BAD_RESPONSE`, run `failed`) — an outage can never prune the mirror.

**Mirror** (`rh_*`, migration `0002`): `rh_keystages(code)`, `rh_year_groups(code → key stage)`,
`rh_subjects(id)`, `rh_units(id → subject)`, `rh_topics(id → unit, objectives JSONB)`,
`rh_availability(key stage, year group, subject, unit|NULL)` — the subject-level edge has
`unit_id NULL` (unique with `NULLS NOT DISTINCT`) — and `rh_sync_runs(job, status, trigger,
started/finished, counts, error)`. Key stages and year groups are keyed by the codes the hub uses
in its query parameters (`KS4`, `Year 10`); subjects, units and topics by hub integer ids.

**`sync_curriculum`** (`CurriculumSync.run`): (1) fetch the whole tree into memory — key stages →
year groups → (key stage, year group) → subjects → units → topics, edges collected on the way,
requests bounded by `HUB_CONCURRENCY`; any failure aborts here, so the mirror is never
half-updated; (2) one transaction: `INSERT … ON CONFLICT DO UPDATE` **only where a compared column
differs** (`written` counts real changes; `synced_at` = last change), delete rows whose id the
hub no longer returned (children first; FK cascades), diff the availability edges, mark the run
`ok` with counts per table + `requests`. A failure marks the run `failed` with the error and logs
one `curriculum sync failed` line an alert can key on. A second run on an unchanged hub writes
nothing but the run row. One run per process at a time (409 `SYNC_ALREADY_RUNNING`).

**Schedule** (`HubScheduler`, APScheduler): first run `SYNC_START_DELAY_MINUTES` after boot, then
every `CURRICULUM_SYNC_HOURS`; `max_instances=1`, coalesced, 1 h misfire grace. `SYNC_ENABLED=false`
keeps the client and manual trigger but no schedule. Built only when `RESOURCEHUB_API_URL`,
`RESOURCEHUB_API_KEY` and `DATABASE_URL` are all set; otherwise `/health` says
`hub_sync: not_configured` and the admin routes answer 503 `HUB_NOT_CONFIGURED`.

**Admin routes** (service secret): `POST /admin/sync?target=curriculum` → 202
`{job, status: "started", trigger: "manual"}` (runs in the background; 409 while one is running);
`GET /admin/sync/status` → `{job, state, last_run_at, last_status, last_success_at, counts,
error, running, scheduler: {enabled, next_run_at}}`. The server relays these for platform admins
(#35).

**Health**: `checks.hub_sync` is `not_configured | not_run | running | ok | failed` (never a
network call — it reads the newest `rh_sync_runs` row, cached after the first run in-process);
`sync.curriculum` carries the status object above and `sync.next_run_at` the scheduler's next
fire. A failed sync degrades `/health` but does not fail `/ready`.

**Job 2 `hub-resources`** (`app/hub/resources.py`, #399) — the mirror of what is *taught* against
the tree, and the grounding for every generated sheet. The curriculum sync mirrors names and ids;
on their own they left a worksheet to be written from six strings and the model's recall.

Runs daily (`RESOURCE_SYNC_HOURS=24`, default), three minutes after the curriculum job so topics
exist to link against. Steps:

1. **Page through `v1/resources`.** `limit` is capped at 100 hub-side however large a value is
   sent, and the envelope carries `total` / `totalPages` — 2,564 resources over 26 pages on
   2026-10-23. Every page is walked; `max_items` (5,000) is a backstop, not a page size. A
   resource published mid-walk shifts the window and repeats a row, so ids are de-duplicated.
2. **Upsert `rh_resources`**, matching `topicTitle` / `unitTitle` to mirror ids on a key that
   strips numbering (`_key`) — the hub names its placements, it does not id them. The untouched
   record travels along in `raw`.
3. **Download and read** everything with a `fileUrl`, 16 at a time (`DOWNLOAD_BATCH`), one commit
   per batch. `app/hub/extract.py` holds a reader per format: `.pptx` (slide text in order with
   its slide number, tables as `a | b`, speaker notes), `.docx` (paragraphs and tables in *body*
   order, because a worksheet's table is the question), `.pdf` (pypdf), and plain text. Of the
   first hundred resources, 49 are PowerPoint, 39 Word and 12 PDF — reading only PDFs grounded a
   sheet in an eighth of the curriculum.
4. **Chunk** into 1,200-character windows with 150 of overlap, preferring a blank-line break, to
   `MAX_DOCUMENT_CHARS` (60,000 — past that a document is a textbook, not a worksheet).

**No embeddings, deliberately.** Retrieval is not a search: the topic is already known, so a
chunk is found by an indexed lookup on `topic_id`. A vector index would only add a way to return
the wrong topic's material.

Extraction is best-effort. A legacy binary `.ppt`, an HTML error page served as a `.docx`, a
scanned PDF with no text layer, a download that times out — each is recorded on the `rh_documents`
row as `unsupported` or `failed:<reason>` so it is not re-downloaded nightly for nothing, and the
sheet is still written without it. `_indexed_urls` skips anything already settled at the same url
in one query; a resource whose file has moved is read again.

**Retrieval** (`app/tools/worksheet_builder/context.py:hub_references`): up to `_MAX_CHUNKS` (4)
chunks for the chosen topic, falling back to the unit's own material, falling back to resource
titles and descriptions. Ordered by `ordinal` *before* `resource_id`, so the budget buys the
opening chunk of each of several resources — where titles and objectives live — rather than four
consecutive chunks of whichever has the lowest id. Never a blocker: nothing indexed for a topic
gives an empty tuple and the sheet is written exactly as it was before.

## Curriculum read API (`app/hub/router.py`, #42)

What the server's curriculum proxy (#35) and the client picker consume. Service secret required;
responses are **camelCase**; every list is **availability-aware** (built from `rh_availability`,
so "different subjects for different year groups" is data, not code).

| Route | Returns |
|-------|---------|
| `GET /curriculum/keystages` | `[{code, name, sortOrder, yearGroups: [{code, name, keyStage, sortOrder}]}]` |
| `GET /curriculum/years?keyStage=` | year groups of one key stage (404 for an unknown code) |
| `GET /curriculum/subjects?keyStage&yearGroup` | subjects offered there; key stage alone = union of its years; no filter = whole mirror. `[{id, name, slug}]` |
| `GET /curriculum/units?subjectId&keyStage&yearGroup` | units of the subject, narrowed to the (key stage, year group) when given; `[{id, subjectId, name, sortOrder, topicCount}]` |
| `GET /curriculum/topics?unitId=` | `[{id, unitId, name, objectives, sortOrder}]` |
| `GET /curriculum/topics/{id}` | topic + `unit`, `subject`, `availableIn: [{keyStage, yearGroup}]`, `slideSummaries` (empty until #43) |
| `GET /curriculum/search?q&keyStage&yearGroup&subjectId&limit` | `{query, hits: [{kind: topic\|unit\|subject, id, name, subject, unit?, availableIn, score}], total}` |

Search is PostgreSQL full text (`websearch_to_tsquery('english')` over names, so `cells` finds
"cell membrane" and multi-word queries work) OR a case-insensitive substring match; prefix
matches rank higher, topics above units above subjects; filters apply through the availability
edges. `q` is 2–200 characters, `limit` ≤ 100. Names only — the hub sends no objectives.

**Conditional requests.** Every response carries `ETag` (weak, from path + query + the last
successful sync time), `Last-Modified` (that sync time) and `Cache-Control: private, max-age=60`;
`If-None-Match` with the current tag → 304. The tag changes only when a sync wrote a new run.

**Empty mirror.** Until the first successful sync the routes answer 503 `SYNC_PENDING` — never an
empty tree a picker would render as "no subjects". No database → 503 `SERVICE_UNAVAILABLE`.
Unknown key stage / subject / unit / topic → 404 `NOT_FOUND`.

## Generation pipeline (`app/core/pipeline`, #46)

`run(tool, request, session=, llm=, metrics=, options=RunOptions(max_repairs, use_cache, user,
on_event))` drives a `ToolDefinition` (`key`, `version`, `prompt_version`, `input_model`,
`output_model`, `build_context`, `generate`, `validate`, `repair`):

```
key = sha256(tool, prompt_version, model, normalised request)   → generation_cache hit? return
context  = tool.build_context(session, request)                 # hub mirror rows (topic/unit/subject)
draft    = tool.generate(llm, request, context)                 # one structured call
findings = tool.validate(draft, request, context, llm)          # deterministic first, critic last
while blocking(findings) and repairs < max_repairs:             # bounded (default 2)
    draft    = tool.repair(llm, draft, blocking(findings), request, context)
    findings = tool.validate(...)
blocking left → raise 422 TOOL_OUTPUT_REJECTED {repairs, findings}
else cache.set(key, draft) → PipelineResult(output, advisory findings, repairs, cached, usage, timings)
```

Events (`PipelineEvent(stage, percent, message, data)`) go to `on_event` in order —
`context` → `draft` → `validate` → `repair:n` → `done` (or a single `cached`) — with monotonic
percentages; #49 relays them over SSE. Every stage is observed in `tool_latency_seconds{tool,stage}`.

**Findings** (`Finding(severity, code, message, item_ref?, suggestion?, validator?)`): `blocking`
drives repair/rejection, `advisory` travels with the result. **Shared validators**
(`app/core/validators`) take the tool's items mapped to `Item(ref, stem, answer?, options?,
correct_index?, difficulty?, marks?, extra)`:

| Validator | Checks | Severity |
|-----------|--------|----------|
| `curriculum_alignment(session, topic_id, unit_id?, subject_id?, key_stage?, year_group?)` | topic in the mirror, under the claimed unit/subject, offered for the key stage + year; objective overlap | blocking / advisory |
| `maths_answers(items)` | sympy: evaluates `extra["expression"]` (arithmetic, algebra, LaTeX `rac`/`	imes`, `^`), solves equations and requires **every** root, numeric tolerance, unit agreement (`36 cm` vs `36 m`); unparseable → advisory `MATHS_UNVERIFIED` | blocking |
| `mcq_options(items)` | ≥ 2 distinct non-empty options, exactly one correct, declared answer matches it | blocking |
| `near_duplicates(items)` | rapidfuzz token-set ratio ≥ 90 % between stems | blocking |
| `difficulty_distribution(items, expected)` / `marks_total(items, expected_total)` | spread vs request (±1); positive marks; total | advisory / blocking |
| `reading_age(items, key_stage)` | mean sentence/word length far above the key stage | advisory |
| `safety(items)` | e-mail, phone, postcode, URL, explicit unsafe terms | blocking |
| `critic(llm, items, tool=, topic=, key_stage=, year_group=)` | second model pass (`validate` purpose) → `CRITIC_*` findings with item refs | as reported |

Reference implementation: `app/tools/_example` (never mounted; used by `tests/test_pipeline.py`).
`python -m app.scaffold tool <key>` generates a tool already wired to the pipeline.

## Jobs (`app/core/jobs.py`, `app/core/jobs_api.py`, #49)

Generations run as jobs: a tool route calls `run_as_job(runner, TOOL_DEFINITION, payload, …)`
and answers **202 `{jobId, status: "queued"}`** (the scaffold does this; `?wait=true` runs inline).
`JobRunner` (`app.state.jobs`, needs `DATABASE_URL`) schedules the pipeline as an asyncio task
under a semaphore (`JOBS_CONCURRENCY`, default 4), records an `engine_jobs` row (status, stage,
percent, result, error, timings) and appends every pipeline event to a per-job, sequence-numbered
in-memory buffer.

- `GET /jobs/{id}` → the row (camelCase). `DELETE /jobs/{id}` → cancels a queued/running job
  (409 when already terminal). Service secret; with a user context the job must belong to that
  user (platform admins see all) — otherwise 403 `JOB_FORBIDDEN`; unknown → 404 `JOB_NOT_FOUND`.
- `GET /jobs/{id}/events` → SSE: `id: <seq>` / `event: progress|done|error|cancelled` /
  `data: {...}` and a `: ping` comment every `JOBS_HEARTBEAT_SECONDS` (15). **`Last-Event-ID`
  resumes**: the buffer is replayed after that sequence number and then followed live, so a
  dropped connection loses nothing; the server relay (#35) forwards the browser's header. A job
  this process no longer holds (restart) answers with one event built from the row. The stream
  ends after the terminal event.
- `done` carries the full `PipelineResult` (`output`, advisory `findings`, `repairs`, `cached`,
  `usage`, `timingsMs`, `promptVersion`); `error` carries the engine error envelope fields.
- `/health` reports `checks.jobs`. A Redis-backed multi-process queue (arq) can replace the
  in-process executor later without changing the routes.

## Rendering (`app/core/render`, #53)

Printed output shared by tools: `maths.py` typesets LaTeX (and calculator-style maths in plain
stems) to inline SVG with ziamath, `figures.py` draws small SVG figures a question can declare,
`templates.py` builds the Jinja environment with the brand base template and `print.css` (A4,
`printer_friendly` / `colourful` themes), and `pdf.py` turns HTML into PDF with WeasyPrint and
caches the file under `MEDIA_DIR/render/…`. A tool adds its own `templates/` folder and a
`render.py`; the first is `app/tools/worksheet_builder` (`docs/tools/worksheet-builder.md`).

WeasyPrint needs Pango/HarfBuzz at import time. The engine image installs them (`Dockerfile`),
CI installs them for the `pdf`-marked tests, and a developer's Windows machine usually lacks them:
there `pdf_available()` is false, PDF routes answer `503 RENDER_UNAVAILABLE`, the `pdf` tests skip,
and PDFs are checked in the container (`docker compose run --rm engine …` or the running stack).

## Token and cost control

- Budgets per tool call (`max_input_tokens`, `max_output_tokens`) and per user/day, enforced before the call.
- Context compaction: only the selected topic's objectives + top-k chunks; summaries cached per topic.
- Cache by content hash; prompt version bump invalidates. Batch questions in one structured call rather than one call per question.
- Every LLM call logged with model, tokens in/out, latency, cost estimate, cache hit, tool, user hash; `/metrics` for Prometheus; `/admin/costs` summary.

## Testing

- `pytest -q` runs everything that needs no external service. Tests marked `db` need PostgreSQL +
  pgvector: set `TEST_DATABASE_URL=postgresql+asyncpg://…` to use one, or have Docker running and
  testcontainers starts a throwaway `pgvector/pgvector:pg17`; otherwise they skip with a reason.
  `pytest -m db` runs only those (they apply the real migrations first).
- The LLM is never called in the default run: tools use `FakeProvider` with scripted answers or
  recorded responses (`tests/fixtures/llm/*.json`, see its README). `pytest -m live` opts in to real
  Gemini calls and needs `GEMINI_API_KEY`.
- The Resource Hub is never called in the default run either: `tests/hub_fake.py` serves the
  recorded tree in `tests/fixtures/hub/`. **Real-data checks live in the `live` suite** and read
  the root `.env`: `tests/test_hub_live.py` (client + full-tree fetch against the hub) —
  `pytest -m live tests/test_hub_live.py -s`. There was a `test_curriculum_live.py` beside it that
  asserted the hub's curriculum as it stood on 2026-09-19; it went red whenever the curriculum
  moved, which is the hub's news to deliver rather than ours, so it was dropped (#280). The sync
  itself is covered without the network by the recorded shapes (#165).
- Each tool: schema tests, validator tests with crafted bad drafts (wrong maths, duplicates, off-topic), repair loop bounds, cache key stability.
  Tool suites under `app/tools/<key>/tests` get the same fixtures as `tests/` from the engine-root
  `conftest.py` (`migrated_url` for `-m db`, `make_settings`, `TEST_SECRET`); the first shipped one
  is `app/tools/worksheet_builder/tests/` with its golden drafts in `fixtures/llm`.
- Tests marked `pdf` need WeasyPrint's native libraries; they skip where those are missing (Windows)
  and run in CI and inside the engine image.
- `ruff check`, `ruff format --check`, `mypy app` in CI.

## Running

```bash
cd engine && python -m venv .venv && . .venv/bin/activate && pip install -e ".[dev]"   # Python 3.12+
alembic upgrade head            # needs DATABASE_URL (repository-root .env or the environment)
uvicorn app.main:app --port 8001 --reload

ruff check . && ruff format --check . && mypy app && pytest -q   # what CI runs
```

Requires Python 3.12+ (the Dockerfile pins 3.12; 3.14 works locally).

Settings are read from the repository-root `.env` (the one configuration file for every service)
and the process environment — the same file Docker Compose passes into the container, so a bare
`uvicorn` beside the running stack needs no extra configuration.

Or via Docker Compose (`docs/infra/docker.md`; `rl_engine`, hot reload, migrations at start). Required env: `DATABASE_URL`, `REDIS_URL`, `ENGINE_SERVICE_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL_*`, `RESOURCEHUB_API_URL`, `RESOURCEHUB_API_KEY`. Optional: `LLM_PROVIDER`, `GEMINI_THINKING_BUDGET`, `LLM_TIMEOUT_SECONDS`, `LLM_MAX_RETRIES`, `LLM_PRICES`.

## Jobs always end (#249, #250)

A generation runs as a job, and a job has two guarantees.

**It ends — but slow is not failed.** The clock measures **silence, not duration**. A sheet with
forty questions, a dozen figures and a slow day at the model provider is still a working sheet, and
cutting it off would throw away both the work and the learner's time. So:

| Clock | Default | What it means |
|---|---|---|
| `JOBS_STALL_SECONDS` | 90 | Longest the job may report **nothing**. Every progress event pushes it back. This is the one that fires. |
| `JOBS_CEILING_SECONDS` | 1800 | Backstop against a job that reports progress for ever. Should never fire. |

Waiting in the queue does not count — the clock starts when the work does, or a busy minute would
fail everything queued behind it.

For that to tell slow apart from stuck, the pipeline has to **keep talking through its long steps**.
A model call is one `await` that can take minutes; `_while_working()` wraps the draft and repair
calls and emits a tick every 15s (`stillWorking: true`, with `waitedSeconds`) so the stream shows
movement and the stall clock keeps resetting. Without it a slow model and a dead one look identical.

On expiry the job goes `failed` with its own code, so a learner sees something they can act on:

```json
{ "code": "TIMEOUT", "message": "The generation stopped responding and was ended. Nothing was lost — try again." }
```

**A failure always reaches the learner.** `_fail()` writes the row and pushes the `error`
event *before* it logs, and the log cannot take the rest down with it. That order is not stylistic:
the old handler spread the error dict straight into `logging`'s `extra`, and an error carries a
`message`, which `logging` keeps for itself. Building the record raised `KeyError` **inside the
except handler**, so the row was never written — every failed generation sat at `running` until
something restarted the engine, and the learner watched a spinner for ever (#252). It only bit in
production, because a quiet logger returns before the record is built and the tests were quiet.

**Closing the page is not an error.** `_sse` keeps the next event in flight as a task; cancelling
that task only *asks* it to stop, so closing the event source straight afterwards closed one that
was still running and logged `RuntimeError: aclose(): asynchronous generator is already running` on
every ordinary disconnect. It now waits for the cancellation to land first.
