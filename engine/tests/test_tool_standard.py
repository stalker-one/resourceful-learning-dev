"""The tool module standard (#48): registry validation, ``GET /tools``, the import boundary and
the scaffold — a scaffolded tool must pass CI (ruff, mypy, pytest) without edits."""

from __future__ import annotations

import ast
import shutil
import subprocess
import sys
import textwrap
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.scaffold import TOOLS_DIR, names, scaffold_tool
from app.tools.registry import discover
from tests.conftest import TEST_SECRET, make_settings
from tests.test_registry import _fake_tools_package

ENGINE_ROOT = Path(__file__).resolve().parents[1]


# --- import boundary ------------------------------------------------------------------------------


def cross_tool_imports(tools_dir: Path) -> list[str]:
    """``"<pkg>/<file>: imports app.tools.<other>"`` for every violation under ``tools_dir``."""
    violations: list[str] = []
    for package in sorted(
        p for p in tools_dir.iterdir() if p.is_dir() and not p.name.startswith(("_", "."))
    ):
        for file in package.rglob("*.py"):
            tree = ast.parse(file.read_text(encoding="utf-8"), filename=str(file))
            for node in ast.walk(tree):
                targets: list[str] = []
                if isinstance(node, ast.Import):
                    targets = [alias.name for alias in node.names]
                elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
                    targets = [node.module]
                for target in targets:
                    parts = target.split(".")
                    if parts[:2] == ["app", "tools"] and len(parts) > 2:
                        other = parts[2]
                        if other not in (package.name, "registry"):
                            violations.append(f"{package.name}/{file.name}: imports {target}")
    return violations


def test_no_tool_imports_another_tool() -> None:
    assert cross_tool_imports(TOOLS_DIR) == []


def test_boundary_check_catches_a_cross_import(tmp_path: Path) -> None:
    root = tmp_path / "tools"
    (root / "alpha").mkdir(parents=True)
    (root / "beta").mkdir()
    (root / "alpha" / "__init__.py").write_text("from app.tools.registry import ToolSpec\n")
    (root / "beta" / "service.py").write_text(
        "from app.tools.alpha.schemas import Thing\nimport app.tools.alpha.prompts\n"
    )
    assert cross_tool_imports(root) == [
        "beta/service.py: imports app.tools.alpha.schemas",
        "beta/service.py: imports app.tools.alpha.prompts",
    ]


# --- registry validation and listing ------------------------------------------------------------


def test_registry_rejects_a_key_that_does_not_match_its_folder(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Folder ↔ key is the uniqueness rule: a second package cannot claim ``alpha``."""
    package = _fake_tools_package(tmp_path, monkeypatch)
    root = Path(package.__path__[0])
    for name, key in (("mismatch", "other-key"), ("dupe", "alpha")):
        (root / name).mkdir()
        (root / name / "__init__.py").write_text(
            textwrap.dedent(f"""
            from fastapi import APIRouter
            from app.tools.registry import ToolSpec
            TOOL = ToolSpec(key="{key}", version="1", router=APIRouter())
            """)
        )
    specs, broken = discover(package)
    assert [s.key for s in specs] == ["alpha", "beta-tool"]
    assert broken["mismatch"] == "TOOL.key 'other-key' does not match package folder 'mismatch'"
    assert broken["dupe"] == "TOOL.key 'alpha' does not match package folder 'dupe'"


def test_tools_index_lists_keys_versions_and_enabled_state() -> None:
    with TestClient(create_app(make_settings())) as client:
        assert client.get("/tools").status_code == 401
        res = client.get("/tools", headers={"x-service-secret": TEST_SECRET})
        assert res.status_code == 200
        assert res.json()["broken"] == {}
        # Shipped tools are listed even when their flag is off; nothing else is.
        assert [(t["key"], t["enabled"]) for t in res.json()["tools"]] == [
            ("english-hub", True),  # shipped: on without FEATURES_ENABLED
            ("flashcards", False),
            ("learning-assistant", True),  # shipped: on every page (#1254)
            ("lesson-studio", False),
            ("revision-roulette", False),
            ("skill-quest-quiz", False),
            ("test-me", False),
            ("worksheet-builder", False),
        ]


# --- scaffold -------------------------------------------------------------------------------------


@pytest.fixture
def probe_tool() -> Iterator[Path]:
    key = "zz-scaffold-probe"
    target = TOOLS_DIR / names(key)["snake"]
    if target.exists():
        shutil.rmtree(target)
    try:
        yield scaffold_tool(key, docs_dir=None)
    finally:
        shutil.rmtree(target, ignore_errors=True)


def test_scaffold_refuses_bad_keys_and_existing_tools(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="kebab-case"):
        scaffold_tool("Not_A_Key", tools_dir=tmp_path, docs_dir=None)
    scaffold_tool("first-tool", tools_dir=tmp_path, docs_dir=None)
    with pytest.raises(FileExistsError):
        scaffold_tool("first-tool", tools_dir=tmp_path, docs_dir=None)
    assert sorted(p.name for p in (tmp_path / "first_tool").iterdir()) == [
        "__init__.py",
        "context.py",
        "generator.py",
        "prompts.py",
        "repair.py",
        "router.py",
        "schemas.py",
        "service.py",
        "tests",
        "validator.py",
    ]


def test_scaffolded_tool_passes_ci_without_edits(probe_tool: Path) -> None:
    """ruff, mypy and its own tests, exactly as CI runs them, on the untouched output."""
    python = sys.executable
    rel = probe_tool.relative_to(ENGINE_ROOT).as_posix()
    checks = [
        [python, "-m", "ruff", "check", rel],
        [python, "-m", "ruff", "format", "--check", rel],
        [python, "-m", "mypy", "-p", f"app.tools.{probe_tool.name}"],
        [python, "-m", "pytest", "-q", "-p", "no:cacheprovider", rel],
    ]
    for command in checks:
        run = subprocess.run(command, cwd=ENGINE_ROOT, capture_output=True, text=True, check=False)  # noqa: S603
        assert run.returncode == 0, f"{' '.join(command[1:])}\n{run.stdout}\n{run.stderr}"

    # It also mounts under its flag and disappears without it.
    with TestClient(create_app(make_settings(features_enabled="zz-scaffold-probe"))) as client:
        headers = {"x-service-secret": TEST_SECRET}
        assert (
            client.get("/tools/zz-scaffold-probe/info", headers=headers).json()["tool"]
            == "zz-scaffold-probe"
        )
        listing = client.get("/tools", headers=headers).json()["tools"]
        probe = [t for t in listing if t["key"] == "zz-scaffold-probe"]
        assert probe == [
            {
                "key": "zz-scaffold-probe",
                "version": "0.1.0",
                "description": probe[0]["description"],
                "enabled": True,
            }
        ]
    with TestClient(create_app(make_settings())) as client:
        assert (
            client.get(
                "/tools/zz-scaffold-probe/info", headers={"x-service-secret": TEST_SECRET}
            ).status_code
            == 404
        )
