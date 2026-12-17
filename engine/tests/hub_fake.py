"""An in-memory Resource Hub for tests: serves ``tests/fixtures/hub/curriculum.json`` over
``httpx.MockTransport`` with the same routes, query parameters and Bearer check as the real API.

Tests mutate ``FakeHub.tree`` between syncs (drop a topic, rename a unit) and can script failures
per path (``fail_next``), so the sync's pruning and partial-failure behaviour is exercised without
a network.
"""

from __future__ import annotations

import copy
import json
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "hub"
API_KEY = "test-hub-key"


def load_tree(name: str = "curriculum") -> dict[str, Any]:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))  # type: ignore[no-any-return]


@dataclass
class FakeHub:
    tree: dict[str, Any] = field(default_factory=load_tree)
    api_key: str = API_KEY
    requests: list[tuple[str, dict[str, str]]] = field(default_factory=list)
    # path → queue of status codes to answer with before serving normally (retry tests).
    fail_next: dict[str, deque[int]] = field(default_factory=dict)
    envelope: str = "data"

    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self._handle)

    def client_kwargs(self) -> dict[str, Any]:
        return {
            "base_url": "https://hub.test/api",
            "api_key": self.api_key,
            "transport": self.transport(),
            "backoff_base_seconds": 0.0,
            "backoff_max_seconds": 0.0,
        }

    def snapshot(self) -> dict[str, Any]:
        return copy.deepcopy(self.tree)

    # --- Tree edits used by tests -------------------------------------------------------------

    def remove_topic(self, topic_id: int) -> None:
        for unit_topics in self.tree["topics"].values():
            unit_topics[:] = [t for t in unit_topics if t["id"] != topic_id]

    def rename_unit(self, unit_id: int, name: str) -> None:
        for units in self.tree["units"].values():
            for unit in units:
                if unit["id"] == unit_id:
                    unit["name"] = name

    def remove_key_stages(self) -> None:
        self.tree["keystages"] = []

    def remove_subject_from_year(self, key_stage: str, year: str, subject_id: int) -> None:
        key = f"{key_stage}|{year}"
        self.tree["subjects"][key] = [
            s for s in self.tree["subjects"].get(key, []) if s["id"] != subject_id
        ]
        self.tree["units"].pop(f"{subject_id}|{key_stage}|{year}", None)

    # --- Request handling -----------------------------------------------------------------------

    def _handle(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path.removeprefix("/api/")
        params = {k: v for k, v in request.url.params.items()}
        self.requests.append((path, params))

        if request.headers.get("Authorization") != f"Bearer {self.api_key}":
            return httpx.Response(401, json={"error": "API key required"})

        queue = self.fail_next.get(path)
        if queue:
            status = queue.popleft()
            return httpx.Response(status, json={"error": f"scripted {status}"})

        try:
            items = self._lookup(path, params)
        except KeyError:
            return httpx.Response(404, text="Cannot GET /api/" + path)
        return httpx.Response(200, json={self.envelope: items} if self.envelope else items)

    def _lookup(self, path: str, params: dict[str, str]) -> list[dict[str, Any]]:
        tree = self.tree
        if path == "v1/curriculum/keystages":
            return list(tree["keystages"])
        if path == "v1/curriculum/years":
            return list(tree["years"].get(params["keyStage"], []))
        if path == "v1/curriculum/subjects":
            return list(tree["subjects"].get(f"{params['keyStage']}|{params['yearGroup']}", []))
        if path == "v1/curriculum/units":
            key = f"{params['subjectId']}|{params['keyStage']}|{params['yearGroup']}"
            return list(tree["units"].get(key, []))
        if path == "v1/curriculum/topics":
            return list(tree["topics"].get(str(params["unitId"]), []))
        if path == "v1/resources":
            page = int(params.get("page", "1"))
            limit = int(params.get("limit", "100"))
            resources: list[dict[str, Any]] = tree.get("resources", [])
            start = (page - 1) * limit
            return resources[start : start + limit]
        raise KeyError(path)
