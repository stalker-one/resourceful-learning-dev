"""Service-secret and user-context enforcement."""

from __future__ import annotations

import base64
import json

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from app.core.auth import CurrentUser, ServiceAuth, UserContext, parse_user_context
from app.core.errors import UnauthorizedError
from app.core.settings import Settings
from app.main import create_app
from tests.conftest import TEST_SECRET, make_settings


def _app_with_protected_routes(settings: Settings) -> FastAPI:
    """A real app plus two routes that use the auth dependencies the way tools will."""
    app = create_app(settings)
    router = APIRouter()

    @router.get("/service-only")
    async def service_only(_: ServiceAuth) -> dict[str, str]:
        return {"ok": "service"}

    @router.get("/whoami")
    async def whoami(user: CurrentUser) -> dict[str, str]:
        return {"user_id": user.user_id, "role": user.role, "school_id": user.school_id}

    app.include_router(router, prefix="/t")
    return app


@pytest.fixture
def protected(settings: Settings) -> TestClient:
    with TestClient(_app_with_protected_routes(settings)) as client:
        yield client


# --- service secret ----------------------------------------------------------------------------


def test_a_request_without_the_secret_is_rejected(protected: TestClient) -> None:
    response = protected.get("/t/service-only")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


def test_a_wrong_secret_is_rejected(protected: TestClient) -> None:
    response = protected.get("/t/service-only", headers={"x-service-secret": "nope"})
    assert response.status_code == 401


def test_an_empty_secret_header_is_rejected(protected: TestClient) -> None:
    response = protected.get("/t/service-only", headers={"x-service-secret": ""})
    assert response.status_code == 401


def test_the_correct_secret_is_accepted(protected: TestClient) -> None:
    response = protected.get("/t/service-only", headers={"x-service-secret": TEST_SECRET})

    assert response.status_code == 200
    assert response.json() == {"ok": "service"}


def test_missing_and_wrong_secrets_produce_the_same_error(protected: TestClient) -> None:
    # Telling a caller *which* one they got wrong is information they should not have.
    missing = protected.get("/t/service-only").json()
    wrong = protected.get("/t/service-only", headers={"x-service-secret": "x"}).json()

    assert missing["error"]["code"] == wrong["error"]["code"]


def test_an_engine_with_no_configured_secret_fails_closed() -> None:
    # Development with a forgotten .env must not become an engine that accepts everything.
    settings = make_settings(engine_service_secret=SecretStr(""))
    with TestClient(_app_with_protected_routes(settings)) as client:
        response = client.get("/t/service-only", headers={"x-service-secret": ""})

    assert response.status_code == 401


# --- user context ------------------------------------------------------------------------------


def _context(**overrides: str) -> dict[str, str]:
    base = {"user_id": "u_1", "role": "teacher", "school_id": "s_1"}
    base.update(overrides)
    return base


def test_user_context_is_parsed_from_plain_json() -> None:
    user = parse_user_context(json.dumps(_context()))
    assert user == UserContext(user_id="u_1", role="teacher", school_id="s_1")


def test_user_context_is_parsed_from_base64_json() -> None:
    encoded = base64.b64encode(json.dumps(_context(role="student")).encode()).decode()
    assert parse_user_context(encoded).role == "student"


@pytest.mark.parametrize(
    "raw",
    [
        "not json at all",
        "{}",
        json.dumps({"user_id": "u_1"}),
        json.dumps(_context(role="superuser")),  # not a known role
        base64.b64encode(b"\xff\xfe").decode(),  # valid base64, not UTF-8
    ],
)
def test_malformed_user_context_is_rejected(raw: str) -> None:
    with pytest.raises(UnauthorizedError):
        parse_user_context(raw)


def test_a_user_route_needs_both_the_secret_and_a_context(protected: TestClient) -> None:
    # Secret alone is not enough for a route that acts on behalf of a user.
    response = protected.get("/t/whoami", headers={"x-service-secret": TEST_SECRET})

    assert response.status_code == 401
    assert "x-user-context" in response.json()["error"]["message"]


def test_a_user_route_rejects_a_context_without_the_secret(protected: TestClient) -> None:
    # The context is only trusted *because* the secret proves the server sent it.
    response = protected.get("/t/whoami", headers={"x-user-context": json.dumps(_context())})
    assert response.status_code == 401


def test_a_user_route_returns_the_parsed_context(protected: TestClient) -> None:
    response = protected.get(
        "/t/whoami",
        headers={"x-service-secret": TEST_SECRET, "x-user-context": json.dumps(_context())},
    )

    assert response.status_code == 200
    assert response.json() == {"user_id": "u_1", "role": "teacher", "school_id": "s_1"}


# --- production boot guard ---------------------------------------------------------------------


@pytest.mark.parametrize("secret", ["", "changeme", "secret", "short"])
def test_production_refuses_to_boot_with_a_weak_secret(secret: str) -> None:
    with pytest.raises(ValidationError, match="ENGINE_SERVICE_SECRET"):
        make_settings(engine_env="production", engine_service_secret=SecretStr(secret))


def test_production_boots_with_a_real_secret() -> None:
    settings = make_settings(
        engine_env="production", engine_service_secret=SecretStr("a-genuinely-long-random-value")
    )
    assert settings.is_production


def test_development_tolerates_a_missing_secret_at_boot() -> None:
    # Booting is allowed so the health endpoint can explain the problem; every protected route
    # still fails closed (covered above).
    settings = make_settings(engine_env="development", engine_service_secret=SecretStr(""))
    assert not settings.is_production


# --- signed user context (#35) ------------------------------------------------------------------


def test_signed_user_context_is_accepted_and_a_forged_signature_rejected(
    app: FastAPI, client: TestClient, auth_headers: dict[str, str]
) -> None:
    import base64
    import json

    from app.core.auth import sign_user_context

    @app.get("/whoami")
    async def whoami(user: CurrentUser) -> dict[str, str | None]:
        return {"user_id": user.user_id, "role": user.role, "plan": user.plan}

    payload = {"user_id": "u1", "role": "teacher", "school_id": "s1", "plan": "full-access"}
    encoded = base64.b64encode(json.dumps(payload).encode()).decode()
    good = sign_user_context(encoded, TEST_SECRET)

    ok = client.get(
        "/whoami", headers={**auth_headers, "x-user-context": encoded, "x-user-signature": good}
    )
    assert ok.status_code == 200
    assert ok.json() == {"user_id": "u1", "role": "teacher", "plan": "full-access"}

    # Unsigned is still accepted until the unified auth makes the signature mandatory.
    assert (
        client.get("/whoami", headers={**auth_headers, "x-user-context": encoded}).status_code
        == 200
    )

    forged = client.get(
        "/whoami",
        headers={**auth_headers, "x-user-context": encoded, "x-user-signature": "ab" * 32},
    )
    assert forged.status_code == 401
    assert forged.json()["error"]["code"] == "UNAUTHORIZED"

    # A tampered payload (role escalation) no longer matches the signature.
    tampered = base64.b64encode(json.dumps({**payload, "role": "platform_admin"}).encode()).decode()
    assert (
        client.get(
            "/whoami",
            headers={**auth_headers, "x-user-context": tampered, "x-user-signature": good},
        ).status_code
        == 401
    )
