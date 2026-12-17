"""Service-to-service authentication.

The engine is internal: the Express server is its only legitimate caller (ADR-0003). Every request
outside the health routes must present the shared secret in ``x-service-secret``. The server also
forwards who the end user is in ``x-user-context`` so tools can scope data and enforce per-user
budgets without the engine owning sessions.

Trust model, stated plainly: the engine trusts ``x-user-context`` *because* the request already
proved it came from the server via the secret, and the engine is not reachable from outside the
Docker network. Cryptographic signing of the context arrives with the unified auth work (Sprint 2);
until then the secret is the boundary.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import secrets
from typing import Annotated, Literal

from fastapi import Depends, Header
from pydantic import BaseModel, ValidationError

from app.core.errors import UnauthorizedError
from app.core.settings import Settings, get_settings

SERVICE_SECRET_HEADER = "x-service-secret"  # noqa: S105 — a header name, not a secret
USER_CONTEXT_HEADER = "x-user-context"
# HMAC-SHA256 (hex) of the raw ``x-user-context`` value, keyed with the service secret. The
# server's engine gateway (#35) always sends it; the engine verifies it whenever it is present,
# and the unified auth work (#28/#29) makes it mandatory.
USER_SIGNATURE_HEADER = "x-user-signature"

Role = Literal["platform_admin", "school_admin", "teacher", "parent", "student"]


class UserContext(BaseModel):
    """Who the end user is, as asserted by the server."""

    model_config = {"frozen": True, "extra": "ignore"}

    user_id: str
    role: Role
    school_id: str
    plan: str | None = None
    weak_areas: list[str] | None = None
    # Hub topic ids the learner is weakest on; tools that sample questions need ids, not names.
    weak_topic_ids: list[int] | None = None


def _constant_time_equal(provided: str, expected: str) -> bool:
    # ``secrets.compare_digest`` needs equal-length inputs to be fully constant-time; padding is
    # unnecessary because a length mismatch already means a wrong secret, and the comparison
    # result is all an attacker could observe either way.
    return secrets.compare_digest(provided.encode(), expected.encode())


def require_service_secret(
    x_service_secret: Annotated[str | None, Header()] = None,
    settings: Annotated[Settings, Depends(get_settings)] = None,  # type: ignore[assignment]
) -> None:
    """FastAPI dependency: rejects any request without the correct service secret.

    Raises :class:`UnauthorizedError` (401) on a missing, empty or mismatched header. Deliberately
    the same error for every failure mode — distinguishing "missing" from "wrong" would tell a
    caller which one they got right.
    """
    expected = settings.engine_service_secret.get_secret_value()

    if not expected:
        # A blank configured secret must fail closed. In production settings already refused to
        # boot; this covers development where someone forgot ``.env`` and would otherwise get an
        # engine that accepts anything.
        raise UnauthorizedError("Service secret is not configured on the engine")

    if not x_service_secret or not _constant_time_equal(x_service_secret, expected):
        raise UnauthorizedError("Missing or invalid service secret")


def parse_user_context(raw: str) -> UserContext:
    """Parses ``x-user-context``: a JSON object, optionally base64-encoded.

    Base64 is accepted so the server can send the header without worrying about characters that
    are awkward in HTTP header values.
    """
    text = raw.strip()

    if not text.startswith("{"):
        try:
            text = base64.b64decode(text, validate=True).decode("utf-8")
        except (binascii.Error, UnicodeDecodeError) as exc:
            raise UnauthorizedError("x-user-context is not valid base64 or JSON") from exc

    try:
        return UserContext.model_validate(json.loads(text))
    except (json.JSONDecodeError, ValidationError) as exc:
        raise UnauthorizedError("x-user-context is malformed") from exc


def sign_user_context(raw: str, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_user_signature(raw: str, signature: str | None, secret: str) -> None:
    """Rejects a context whose signature is present but wrong (a forged or tampered header)."""
    if signature is None:
        return
    expected = sign_user_context(raw.strip(), secret)
    if not hmac.compare_digest(expected, signature.strip().lower()):
        raise UnauthorizedError("x-user-context signature is invalid")


def require_user_context(
    _: Annotated[None, Depends(require_service_secret)],
    x_user_context: Annotated[str | None, Header()] = None,
    x_user_signature: Annotated[str | None, Header()] = None,
    settings: Annotated[Settings, Depends(get_settings)] = None,  # type: ignore[assignment]
) -> UserContext:
    """FastAPI dependency: the service secret *and* a well-formed (and, when signed, verified)
    user context.

    For endpoints that act on behalf of a user. Endpoints the server calls on its own behalf
    (sync triggers, admin summaries) depend on :func:`require_service_secret` alone.
    """
    if not x_user_context:
        raise UnauthorizedError("x-user-context header is required")
    verify_user_signature(
        x_user_context, x_user_signature, settings.engine_service_secret.get_secret_value()
    )
    return parse_user_context(x_user_context)


ServiceAuth = Annotated[None, Depends(require_service_secret)]
CurrentUser = Annotated[UserContext, Depends(require_user_context)]
