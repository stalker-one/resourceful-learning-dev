"""``/health`` and ``/metrics`` — reachable without the service secret, and honest."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app import __version__
from app.main import create_app
from tests.conftest import make_settings


def test_health_is_reachable_without_the_service_secret(client: TestClient) -> None:
    # Docker healthchecks cannot present the secret, so this route must be open.
    response = client.get("/health")
    assert response.status_code == 200


def test_health_reports_version_and_uptime(client: TestClient) -> None:
    body = client.get("/health").json()

    assert body["status"] == "ok"
    assert body["version"] == __version__
    assert body["env"] == "test"
    assert isinstance(body["uptime_seconds"], float)
    assert body["uptime_seconds"] >= 0


def test_health_does_not_fabricate_checks_that_do_not_exist(client: TestClient) -> None:
    # No database, hub or redis in the test settings: each is reported as such, never as healthy.
    body = client.get("/health").json()
    assert body["checks"]["db"] == "not_configured"
    assert body["checks"]["redis"] == "not_configured"
    assert body["checks"]["hub_sync"] == "not_configured"


def test_health_reports_the_tool_registry_state(client: TestClient) -> None:
    body = client.get("/health").json()

    assert set(body["tools"]) == {"mounted", "disabled", "broken"}
    # Nothing is enabled in the test settings; only shipped tools mount regardless.
    assert body["tools"]["mounted"] == ["english-hub", "learning-assistant"]


def test_metrics_serves_prometheus_text(client: TestClient) -> None:
    response = client.get("/metrics")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/plain")
    assert "engine_up 1" in response.text
    assert "engine_requests_total" in response.text


def test_metrics_can_be_disabled() -> None:
    app = create_app(make_settings(metrics_enabled=False))
    with TestClient(app) as client:
        response = client.get("/metrics")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


def test_every_response_carries_a_request_id(client: TestClient) -> None:
    response = client.get("/health")
    assert response.headers.get("x-request-id")


def test_a_caller_supplied_request_id_is_echoed_back(client: TestClient) -> None:
    # So a request can be traced from the server's log straight into the engine's.
    response = client.get("/health", headers={"x-request-id": "trace-abc-123"})
    assert response.headers["x-request-id"] == "trace-abc-123"


def test_unknown_routes_use_the_standard_error_shape(client: TestClient) -> None:
    response = client.get("/health/nope")

    assert response.status_code == 404
    body = response.json()
    assert set(body) == {"error"}
    assert body["error"]["code"] == "NOT_FOUND"
    assert isinstance(body["error"]["message"], str)
    assert body["error"]["request_id"] == response.headers["x-request-id"]


def test_openapi_docs_are_not_exposed(client: TestClient) -> None:
    # The engine is internal; an OpenAPI page is a map for anyone who reaches it by mistake.
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404, path
