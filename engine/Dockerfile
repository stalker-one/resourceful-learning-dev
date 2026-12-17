# Resourceful Learning AI engine.
#
# Nothing is compiled, so there is no builder stage: `base` is the whole runtime. `dev` adds the
# test tooling for the development stack, and `prod` is last so a plain build still ships lean.
# Installing pytest into a running container instead loses it on the next build (#233).
#
# WeasyPrint (worksheet PDFs, #53) needs Pango/HarfBuzz and a font at run time; they are the only
# system packages, kept in one layer with the package lists removed.

FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b libharfbuzz-subset0 libffi8 \
        fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

# Run as a dedicated user. The engine handles downloaded files and user-supplied prompts; if any of
# that ever leads to code execution, it must not be as root.
RUN groupadd --system engine && useradd --system --gid engine --create-home engine

WORKDIR /app

# Dependencies first so they cache independently of source changes.
COPY pyproject.toml ./
RUN pip install --upgrade pip && pip install .

COPY app ./app
COPY alembic.ini docker-entrypoint.sh ./
COPY alembic ./alembic
# MEDIA_DIR (rendered PDFs): compose mounts a volume here, and the engine user must own it.
RUN chmod +x docker-entrypoint.sh && mkdir -p /app/media && chown engine:engine /app/media

USER engine

EXPOSE 8001

# /ready is 200 only when every configured dependency (database, redis) answers.
# curl is not in the slim image; Python is, and it is one fewer package to keep patched.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8001/ready', timeout=3).status == 200 else 1)"

ENTRYPOINT ["./docker-entrypoint.sh"]


# --- development ---------------------------------------------------------------------------------
# pytest, ruff and mypy. The files pytest also needs - the root test package, its conftest and
# pyproject.toml, which carries the markers - are bind-mounted by docker-compose.dev.yml rather
# than copied: tests are in .dockerignore, and mounting them means a test edit needs no rebuild.
FROM base AS dev

USER root
RUN pip install ".[dev]"
USER engine


# --- production ----------------------------------------------------------------------------------
# Last, so `docker build` with no --target ships the image without any of the above.
FROM base AS prod
