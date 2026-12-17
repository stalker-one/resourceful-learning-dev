"""Request-scoped context: who is asking, and which request this is.

The request id already lives in a ``ContextVar`` (``app.core.logging``); this adds the user the
server asserted in ``x-user-context`` so log lines, LLM call records and per-user budgets can
name the user without threading it through every signature. Both are set by the middleware
installed in ``app.main`` and cleared when the request ends.
"""

from __future__ import annotations

from contextvars import ContextVar
from dataclasses import dataclass

from app.core.auth import UserContext
from app.core.logging import get_request_id

_user: ContextVar[UserContext | None] = ContextVar("user_context", default=None)


@dataclass(frozen=True, slots=True)
class RequestContext:
    request_id: str | None
    user: UserContext | None

    @property
    def user_id(self) -> str | None:
        return self.user.user_id if self.user else None

    @property
    def school_id(self) -> str | None:
        return self.user.school_id if self.user else None


def set_user_context(user: UserContext | None) -> None:
    _user.set(user)


def get_user_context() -> UserContext | None:
    return _user.get()


def current_context() -> RequestContext:
    """The request id and user for the current task, or empty values outside a request."""
    return RequestContext(request_id=get_request_id(), user=get_user_context())


def log_fields() -> dict[str, str]:
    """Fields the JSON formatter appends to every line: ``user_id``, ``role``, ``school_id``."""
    user = get_user_context()
    if user is None:
        return {}
    return {"user_id": user.user_id, "role": user.role, "school_id": user.school_id}
