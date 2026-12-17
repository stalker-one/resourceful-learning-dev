"""Tool discovery, feature flags, and isolation of a broken tool."""

from __future__ import annotations

import textwrap
from pathlib import Path
from types import ModuleType

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

from app.tools.registry import ToolSpec, discover, mount
from tests.conftest import TEST_SECRET, make_settings


def _fake_tools_package(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    """Builds an importable ``fake_tools`` package on disk with three tools in it.

    Written to disk rather than mocked so discovery exercises the real ``pkgutil`` / ``importlib``
    path — that is where a registry bug would actually live.
    """
    root = tmp_path / "fake_tools"
    root.mkdir()
    (root / "__init__.py").write_text("")

    def tool(name: str, body: str) -> None:
        pkg = root / name
        pkg.mkdir()
        (pkg / "__init__.py").write_text(textwrap.dedent(body))

    tool(
        "alpha",
        """
        from fastapi import APIRouter
        from app.tools.registry import ToolSpec
        router = APIRouter()

        @router.get("/ping")
        async def ping():
            return {"tool": "alpha"}

        TOOL = ToolSpec(key="alpha", version="1", router=router)
        """,
    )
    tool(
        "beta_tool",
        """
        from fastapi import APIRouter
        from app.tools.registry import ToolSpec
        TOOL = ToolSpec(key="beta-tool", version="1", router=APIRouter())
        """,
    )
    tool(
        "broken",
        """
        raise RuntimeError("this tool cannot import")
        """,
    )
    tool(
        "no_tool_attr",
        """
        # A package that forgot to expose TOOL.
        x = 1
        """,
    )

    monkeypatch.syspath_prepend(str(tmp_path))
    import importlib

    return importlib.import_module("fake_tools")


def test_discovery_finds_valid_tools_and_reports_broken_ones(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    package = _fake_tools_package(tmp_path, monkeypatch)

    specs, broken = discover(package)

    assert [spec.key for spec in specs] == ["alpha", "beta-tool"]
    assert set(broken) == {"broken", "no_tool_attr"}
    assert "RuntimeError" in broken["broken"]
    assert "TOOL" in broken["no_tool_attr"]


def test_a_broken_tool_does_not_stop_the_engine_booting(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # A crash loop at boot is far harder to diagnose than a health endpoint saying which tool
    # failed and why.
    package = _fake_tools_package(tmp_path, monkeypatch)
    app = FastAPI()

    report = mount(app, make_settings(features_enabled="*"), package)

    assert report.mounted == ["alpha", "beta-tool"]
    assert "broken" in report.broken


def test_only_flagged_tools_are_mounted(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    package = _fake_tools_package(tmp_path, monkeypatch)
    app = FastAPI()

    report = mount(app, make_settings(features_enabled="alpha"), package)

    assert report.mounted == ["alpha"]
    assert report.disabled == ["beta-tool"]


def test_a_disabled_tool_has_no_routes_at_all(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # "Disabled" must mean the route does not exist — not that it exists and returns 403.
    package = _fake_tools_package(tmp_path, monkeypatch)
    app = FastAPI()
    mount(app, make_settings(features_enabled="beta-tool"), package)

    with TestClient(app) as client:
        assert client.get("/tools/alpha/ping").status_code == 404


def test_an_enabled_tool_is_served_under_its_key(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    package = _fake_tools_package(tmp_path, monkeypatch)
    app = FastAPI()
    mount(app, make_settings(features_enabled="alpha"), package)

    with TestClient(app) as client:
        response = client.get("/tools/alpha/ping")

    assert response.status_code == 200
    assert response.json() == {"tool": "alpha"}


def test_wildcard_enables_everything(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    package = _fake_tools_package(tmp_path, monkeypatch)
    report = mount(FastAPI(), make_settings(features_enabled="*"), package)
    assert report.disabled == []


def test_no_flags_mounts_nothing(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    # Off by default: a tool must be switched on deliberately, never shipped by omission.
    package = _fake_tools_package(tmp_path, monkeypatch)
    report = mount(FastAPI(), make_settings(features_enabled=""), package)
    assert report.mounted == []
    assert set(report.disabled) == {"alpha", "beta-tool"}


def test_feature_flag_parsing_trims_and_ignores_blanks() -> None:
    settings = make_settings(features_enabled=" alpha , ,beta-tool,")
    assert settings.enabled_features == frozenset({"alpha", "beta-tool"})


@pytest.mark.parametrize("bad_key", ["Alpha", "alpha_tool", "-alpha", "alpha-", "alpha--tool", ""])
def test_tool_keys_must_be_kebab_case(bad_key: str) -> None:
    with pytest.raises(ValueError, match="kebab-case"):
        ToolSpec(key=bad_key, version="1", router=APIRouter())


def test_the_real_tools_package_holds_exactly_the_shipped_tools() -> None:
    # Pinned so a stray package cannot appear unnoticed; extend when a tool lands.
    specs, broken = discover()
    assert [spec.key for spec in specs] == [
        "english-hub",
        "flashcards",
        "learning-assistant",
        "lesson-studio",
        "revision-roulette",
        "skill-quest-quiz",
        "test-me",
        "worksheet-builder",
    ]
    assert broken == {}


def test_mounted_tool_routes_still_require_the_service_secret(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A tool router does not get auth for free — it must declare the dependency.

    Pinned as a *negative* test on purpose: the fake ``alpha`` tool declares no auth, so its route
    is open. Real tools depend on ``ServiceAuth``/``CurrentUser`` per the auth tests. This documents
    that the registry does not silently inject auth, which is the behaviour to keep in mind when
    writing a tool.
    """
    package = _fake_tools_package(tmp_path, monkeypatch)
    from app.main import create_app

    app = create_app(make_settings(features_enabled="*"))
    mount(app, make_settings(features_enabled="alpha"), package)

    with TestClient(app) as client:
        open_route = client.get("/tools/alpha/ping")
        assert open_route.status_code == 200
        with_secret = client.get("/tools/alpha/ping", headers={"x-service-secret": TEST_SECRET})
        assert with_secret.status_code == 200
