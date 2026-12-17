#!/bin/sh
# Apply pending migrations, then serve. With no DATABASE_URL the engine still boots (health reports
# the database as not configured) so a misconfigured deploy is diagnosable from /health.
#
# Any arguments replace the default uvicorn command (docker-compose.dev.yml passes `--reload`);
# migrations run either way.
set -eu

if [ -n "${DATABASE_URL:-}" ]; then
  echo "engine: applying migrations"
  alembic upgrade head
fi

if [ "$#" -gt 0 ]; then
  exec "$@"
fi

exec uvicorn app.main:app --host 0.0.0.0 --port "${ENGINE_PORT:-8001}"
