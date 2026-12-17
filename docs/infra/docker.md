# Docker Compose stack

One stack at the repository root runs the whole platform locally and on the VPS. Five services,
nothing else:

| Service | Container | Image / build | Role |
|---------|-----------|---------------|------|
| `client` | `rl_client` | `client/Dockerfile` — `dev`: Vite with HMR; `prod`: nginx serving the bundle **and proxying `/api`, `/uploads` to the server** | the single entry point |
| `server` | `rl_server` | `server/Dockerfile` — `dev`: `tsx watch`; `prod`: `node dist/main.js`, non-root | Express gateway; talks to MongoDB **by URL** |
| `engine` | `rl_engine` | `engine/Dockerfile` — Python 3.12, non-root; runs `alembic upgrade head` at start | FastAPI AI engine |
| `postgres` | `rl_postgres` | `pgvector/pgvector:pg17`, volume `rl_pg_data` | engine database (`CREATE EXTENSION vector` on first start) |
| `redis` | `rl_redis` | `redis:7-alpine --appendonly yes`, volume `rl_redis_data` | queues, cache, rate limits |

Deliberately **not** in the stack:

- **MongoDB.** The server connects to `MONGODB_URI` (Atlas or any reachable instance), the same
  value it uses when run bare. No Mongo container, credentials or volume.
- **TLS / certbot / an edge nginx.** Production is fronted by the host's own nginx with a server
  block + symlink (`infra/nginx/host-server-block.conf.example`); certificates are the host's
  business and never appear in compose or in the repository.

Everything is prefixed so it is unmistakable on a shared Docker host: containers `rl_<service>`,
volumes `rl_<name>`, network `rl_net`, images `rl-<service>:<IMAGE_TAG>` (`COMPOSE_PROJECT_NAME`
changes the prefix).

Three files; which ones are read decides the environment:

| File | Role |
|------|------|
| `docker-compose.yml` | Base: every service, its healthcheck, the wiring. Publishes nothing. |
| `docker-compose.dev.yml` | Bind-mounted source, hot reload, every port on localhost. **Read by default** via `COMPOSE_FILE` in `.env`. |
| `docker-compose.prod.yml` | Images built on the host, `restart: unless-stopped`, memory/CPU limits, client published on **loopback only** for the host nginx. |

## Quick start

```bash
cp .env.example .env            # fill in: MONGODB_URI, JWT_SECRET, ENGINE_SERVICE_SECRET (+ GEMINI_API_KEY)
docker compose up -d --build    # or: make up
docker compose ps               # every service reaches "healthy"
```

Then: client at <http://localhost:5173>, API at <http://localhost:5002/api/health>, engine at
<http://localhost:8001/health> (ports per `*_PORT` in `.env`).

## One configuration for both ways of running

The same files feed a bare process and a container, so switching between `docker compose up`
and `npm run dev` / `uvicorn` never means a second copy of a secret:

| File | Read by |
|------|---------|
| root `.env` | the only configuration file: compose (interpolation **and** `env_file` into client, server and engine) and every bare process (server `loadDotenv`, engine `ENV_FILES`, Vite `envDir`) |

Compose adds **wiring only**, through `environment` (which beats `env_file`): `DATABASE_URL` and
`REDIS_URL` pointing at the `postgres` / `redis` containers, `ENGINE_BASE_URL=http://engine:8001`,
`ENGINE_PORT=8001` inside the engine container, `PORT`, `NODE_ENV`, `ENGINE_ENV`, `CLIENT_URI`.
The root `.env` carries the localhost versions of those (`DATABASE_URL=…@localhost:5433/…`,
`REDIS_URL=redis://localhost:6380/0`, `ENGINE_BASE_URL=http://localhost:8001`) so a bare process
reaches the compose databases on their published ports. Keep them in step with `*_PORT`.

Secrets are never baked into images; the dockerignores exclude `.env*`.

## Host ports

Every published port is overridable in `.env` so the stack coexists with other projects on the
same machine. Only what localhost sees changes; the container side is fixed.

| Variable | Default | Container |
|----------|---------|-----------|
| `CLIENT_PORT` | 5173 (dev) / 8080 loopback (prod) | client 5173 (Vite) / 80 (nginx) |
| `SERVER_PORT` | 5002 | server 5002 |
| `ENGINE_PORT` | 8001 | engine 8001 |
| `POSTGRES_PORT` | **5433** | postgres 5432 |
| `REDIS_PORT` | **6380** | redis 6379 |

Postgres and Redis deliberately do not default to 5432 / 6379: a local PostgreSQL or Redis
service on a developer machine listens there and silently shadows the container (the host binds
succeed, but connections land on the local service). If another project already owns a port
(e.g. 8001), set `ENGINE_PORT=8011` and update `ENGINE_BASE_URL` in the root `.env` for the
bare-process case; compose itself is unaffected.

## Development flow

`docker compose up -d --build` once, then edit files — the containers reload:

- **client** — source bind-mounted at `/app`, Vite HMR with `CHOKIDAR_USEPOLLING` (Windows/macOS
  bind mounts raise no inotify events). Proxy target is `http://server:5002/api`.
- **server** — `tsx watch` over the bind-mounted tree, `CHOKIDAR_USEPOLLING`. `node_modules`
  stays in the container (an anonymous volume) so the host platform never leaks in.
- **engine** — `uvicorn --reload` with `WATCHFILES_FORCE_POLLING`; only `app/` and `alembic/` are
  mounted. Migrations run at every start. A dependency change (`pyproject.toml`,
  `package.json`) needs `docker compose up -d --build <service>`; for client/server add
  `--renew-anon-volumes` so the container's `node_modules` volume is rebuilt from the new image.

A bare `npm run dev` / `uvicorn` beside the running stack works from the same root `.env`
because the databases are published on localhost.

## Commands

```bash
make up            # docker compose up -d --build
make down          # stop, keep volumes
make ps            # status + health
make logs          # tail everything;  make logs-engine  for one service
make shell-server  # sh inside a container
make test          # npm test (server) + pytest (engine), inside the containers
make lint          # eslint (client, server) + ruff (engine)
make migrate       # alembic upgrade head (also runs automatically when the engine starts)
make config        # render + validate the dev configuration
make clean         # down -v — DELETES ALL LOCAL DATA, asks for confirmation
```

`make test` and `make lint` reach into the engine container for pytest and ruff, so the **dev image
carries the test tooling**: `engine/Dockerfile` has a `dev` stage that installs `.[dev]`, and
`docker-compose.dev.yml` selects it and mounts `tests/`, `conftest.py` and `pyproject.toml` so a test
edit needs no rebuild (#233). The production image is built from the `prod` stage and carries none
of it. To run a subset directly:

```bash
docker compose exec engine pytest -q -m "not live and not db"
docker compose exec engine ruff check app
docker compose exec engine mypy
```

Production is always explicit (never selected by `.env`):

```bash
make prod-config   # validate the prod file set — needs CLIENT_URI set to the public origin
make prod-build    # build the prod images on this host
make prod-up       # docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
make prod-down
```

## Production topology

```
internet ──▶ host nginx (server block, TLS on the host) ──▶ 127.0.0.1:CLIENT_PORT
                                                              │ rl_client (nginx)
                                                              ├── /            static bundle
                                                              ├── /api/  ───▶  rl_server:5002 ──▶ MongoDB (URL)
                                                              └── /uploads/ ─▶ rl_server:5002      │
                                                                                                   └─▶ rl_engine:8001 ──▶ rl_postgres, rl_redis
```

- Only the client container publishes a port, and only on loopback. `server`, `engine`,
  `postgres` and `redis` are reachable by service name on `rl_net` alone.
- `infra/nginx/host-server-block.conf.example` is the host server block: copy to
  `/etc/nginx/sites-available/resourceful-learning`, symlink into `sites-enabled`, set the
  `server_name` and the port, `nginx -t && systemctl reload nginx`. TLS is added on the host
  afterwards (certbot's nginx plugin rewrites the block); nothing about certificates is versioned.
- The client's nginx and the host block both run with `proxy_buffering off` and a 300 s read
  timeout so engine SSE streams (generation progress) are delivered as they happen, and
  `client_max_body_size 100M` for uploads.
- `server → engine` is `http://engine:8001` with `x-service-secret`.
- Every service has a healthcheck; nothing starts before what it depends on is healthy: engine
  waits for Postgres and Redis, server for Redis and the engine, client for the server.
- Prod: `restart: unless-stopped`, per-service memory limits (`deploy.resources`), json-file
  logging capped at 3 × 10 MB on every service, images built on the host (`IMAGE_TAG` names them).
- Prod images run as non-root (`node`, `engine`). The **dev** targets of client and server run as
  root: they bind-mount the source tree and need to write caches into it.

## Data

Named volumes: `rl_pg_data`, `rl_redis_data`, `rl_uploads` (server), `rl_engine_media` (`MEDIA_DIR=/app/media`: rendered
PDFs, downloaded hub files). `docker compose down` keeps them; only `make clean` / `down -v`
destroys them. MongoDB data lives wherever `MONGODB_URI` points.

Backups (Sprint 10): nightly `pg_dump` (+ `mongodump` against the URL) to off-host storage;
restore drill in `docs/infra/runbooks/`.
