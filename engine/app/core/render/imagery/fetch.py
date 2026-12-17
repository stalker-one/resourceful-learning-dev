"""The one way this package talks to an image library (#402).

Every source does the same thing — one GET, parse JSON, hand back candidates — and every source
has the same obligation: a library that is slow, rate-limited, blocked or simply wrong must cost
a picture and never a worksheet. Putting the request here means that promise is kept in one
place rather than re-made, slightly differently, in each adapter.

The User-Agent matters more than it looks. Wikimedia's robot policy wants a real agent with a
contact address and answers 403 to anything that looks anonymous, and several of the other APIs
rate-limit by agent. One honest string, with a URL and an address that reaches us, is sent to
all of them.
"""

from __future__ import annotations

import logging
from typing import Any

import httpx

log = logging.getLogger(__name__)

#: Names the project and gives two ways to reach us, which is what the stricter APIs ask for.
USER_AGENT = (
    "ResourcefulLearning/1.0 (worksheet illustrations; "
    "https://resourcefullearning.co.uk; support@resourcefullearning.co.uk)"
)


async def fetch_json(
    client: httpx.AsyncClient,
    url: str,
    *,
    params: dict[str, str] | None = None,
    headers: dict[str, str] | None = None,
    source: str = "",
) -> Any:
    """The library's answer as parsed JSON, or ``None`` if it did not give us one.

    Never raises. A source that fails is one source: the resolver still has the others, and
    behind them the generator, so the question gets a picture either way.
    """
    try:
        response = await client.get(
            url,
            params=params,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json", **(headers or {})},
        )
        response.raise_for_status()
        return response.json()
    except Exception as exc:
        status = getattr(getattr(exc, "response", None), "status_code", None)
        log.info(
            "image source unavailable",
            extra={"source": source, "reason": type(exc).__name__, "status": status},
        )
        return None


def items(body: Any, *keys: str) -> list[Any]:
    """Walk ``body`` down ``keys`` and return whatever list is there, or []."""
    node: Any = body
    for key in keys:
        if not isinstance(node, dict):
            return []
        node = node.get(key)
    return [item for item in node] if isinstance(node, list) else []


__all__ = ["USER_AGENT", "fetch_json", "items"]
