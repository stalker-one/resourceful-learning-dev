"""The one error shape the engine returns.

Every failure — HTTP errors raised by FastAPI, validation errors, and unexpected exceptions —
leaves the process as::

    {"error": {"code": "SOME_CODE", "message": "human readable",
               "request_id": "...", "details": ...}}

A single shape means the server's engine gateway has one thing to parse. ``code`` is stable
and machine-readable (feature-prefixed for tool errors, e.g. ``WORKSHEET_GENERATION_FAILED``);
``message`` is for humans and may change.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import get_request_id

log = logging.getLogger(__name__)


class EngineError(Exception):
    """Base for errors the engine raises deliberately.

    Subclass per domain (tool errors carry the feature key as their ``code`` prefix). Anything not
    derived from this is treated as an unexpected failure and reported as ``INTERNAL_ERROR``
    without leaking its message.
    """

    status_code: int = 500
    code: str = "ENGINE_ERROR"

    def __init__(self, message: str, *, details: Any | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class UnauthorizedError(EngineError):
    status_code = 401
    code = "UNAUTHORIZED"


class NotFoundError(EngineError):
    status_code = 404
    code = "NOT_FOUND"


class ServiceUnavailableError(EngineError):
    """A dependency the request needs (database, model, hub) is not configured or not reachable."""

    status_code = 503
    code = "SERVICE_UNAVAILABLE"


def error_body(code: str, message: str, *, details: Any | None = None) -> dict[str, Any]:
    body: dict[str, Any] = {"code": code, "message": message, "request_id": get_request_id()}
    if details is not None:
        body["details"] = details
    return {"error": body}


# Map the HTTP statuses FastAPI raises itself onto stable codes, so a bare ``HTTPException(404)``
# from a router still comes out in the standard shape with a meaningful ``code``.
_STATUS_CODES: dict[int, str] = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
}


def _sayable(errors: Iterable[Any]) -> list[dict[str, Any]]:
    """Pydantic's error list, with the parts that cannot be serialised taken out.

    A `value_error` raised by a field or model validator carries the exception object itself in
    `ctx`, and `json.dumps` cannot encode it. The handler then raised *inside* the error path, so
    the generic 500 handler caught it and the caller was told "the engine hit an unexpected
    error" for what was an ordinary bad request. Every validator that raises `ValueError`
    anywhere in this service hit this (#1027).

    `url` goes too: a link to pydantic's documentation is nothing the caller can act on.
    """
    cleaned: list[dict[str, Any]] = []
    for error in errors:
        row = {key: value for key, value in dict(error).items() if key != "url"}
        ctx = row.get("ctx")
        if isinstance(ctx, dict):
            # Keep what the context says, not the object it says it with.
            row["ctx"] = {key: str(value) for key, value in ctx.items()}
        cleaned.append(row)
    return cleaned


def install_error_handlers(app: FastAPI) -> None:
    """Registers handlers so every error path produces :func:`error_body`."""

    @app.exception_handler(EngineError)
    async def _engine_error(_: Request, exc: EngineError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_body(exc.code, exc.message, details=exc.details),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = _STATUS_CODES.get(exc.status_code, "HTTP_ERROR")
        message = exc.detail if isinstance(exc.detail, str) else code.replace("_", " ").title()
        return JSONResponse(
            status_code=exc.status_code,
            content=error_body(code, message),
            headers=dict(exc.headers or {}),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content=error_body(
                "VALIDATION_ERROR", "Request failed validation", details=_sayable(exc.errors())
            ),
        )

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception) -> JSONResponse:
        # Logged with the traceback for us; the caller gets a generic message. An unexpected
        # exception's text can contain paths, SQL, or worse — none of that belongs in a response.
        log.exception("unhandled error", exc_info=exc)
        return JSONResponse(
            status_code=500,
            content=error_body("INTERNAL_ERROR", "The engine hit an unexpected error"),
        )
