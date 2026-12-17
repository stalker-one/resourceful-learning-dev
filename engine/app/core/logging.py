"""Structured JSON logging with request-id propagation.

Stdlib only — one JSON line per record, so the Docker log driver and any collector can parse it
without a sidecar. The request id lives in a :class:`contextvars.ContextVar` so it follows the
request through ``await`` points without being threaded through every function signature.

Secrets never go through here on purpose: the settings object wraps them in ``SecretStr`` and this
formatter serialises whatever it is given verbatim, so keep it that way.
"""

from __future__ import annotations

import json
import logging
import sys
import uuid
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)

REQUEST_ID_HEADER = "x-request-id"

# Attributes every LogRecord carries that are noise in a JSON line.
_STANDARD_ATTRS = frozenset(
    {
        "name", "msg", "args", "levelname", "levelno", "pathname", "filename", "module",
        "exc_info", "exc_text", "stack_info", "lineno", "funcName", "created", "msecs",
        "relativeCreated", "thread", "threadName", "processName", "process", "message",
        "taskName",
        # uvicorn attaches an ANSI-coloured duplicate of msg; useless in a JSON line.
        "color_message",
    }
)  # fmt: skip


def get_request_id() -> str | None:
    return _request_id.get()


def set_request_id(value: str | None) -> None:
    _request_id.set(value)


def new_request_id() -> str:
    return uuid.uuid4().hex


class JsonFormatter(logging.Formatter):
    """Renders each record as one JSON object on one line."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.fromtimestamp(record.created, tz=UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }

        request_id = get_request_id()
        if request_id:
            payload["request_id"] = request_id

        # Who the request acts for (set by the context middleware); imported lazily because
        # app.core.context depends on this module.
        from app.core.context import log_fields

        payload.update(log_fields())

        # Anything passed via ``extra=`` becomes a top-level field.
        for key, value in record.__dict__.items():
            if key not in _STANDARD_ATTRS and not key.startswith("_"):
                payload[key] = value

        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)

        return json.dumps(payload, default=str, ensure_ascii=False)


def configure_logging(level: str) -> None:
    """Installs the JSON formatter on the root logger. Idempotent."""
    root = logging.getLogger()
    root.setLevel(level)

    # Replace rather than append, so re-running (tests, reload) does not duplicate every line.
    for handler in list(root.handlers):
        root.removeHandler(handler)

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    root.addHandler(handler)

    # Uvicorn installs its own handlers with a plain-text formatter; route them through ours so
    # the access log is JSON too.
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        uv = logging.getLogger(name)
        uv.handlers.clear()
        uv.propagate = True
