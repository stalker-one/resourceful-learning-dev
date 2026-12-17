"""Tool discovery and mounting.

A tool is any subpackage of ``app.tools`` whose ``__init__`` exposes ``TOOL``, a :class:`ToolSpec`.
The registry imports each one, filters by ``FEATURES_ENABLED``, and mounts the enabled routers at
``/tools/<key>``. A disabled tool's router is never included, so its routes do not exist — which is
what "disabled" has to mean for the feature-module standard to hold.

Discovery is by filesystem, not by a hand-maintained list: adding a feature is creating its folder,
and deleting one is deleting its folder. If a list had to be edited too, it would drift.
"""

from __future__ import annotations

import importlib
import logging
import pkgutil
import re
from dataclasses import dataclass, field
from types import ModuleType

from fastapi import APIRouter, FastAPI, Request

from app.core.auth import ServiceAuth
from app.core.settings import Settings

log = logging.getLogger(__name__)

# Feature keys are kebab-case and identical across client, server and engine.
_KEY_PATTERN = re.compile(r"^[a-z][a-z0-9]*(-[a-z0-9]+)*$")


@dataclass(frozen=True)
class ToolSpec:
    """What a tool package declares about itself."""

    key: str
    version: str
    router: APIRouter
    description: str = ""
    #: A tool behind a shipped product page rather than an experiment: it mounts whatever
    #: ``FEATURES_ENABLED`` says, the way the server keeps shipped pages on (#436, #413). An
    #: allowlist of tools would otherwise switch the page's engine half off under it.
    shipped: bool = False

    def __post_init__(self) -> None:
        if not _KEY_PATTERN.match(self.key):
            msg = f"tool key {self.key!r} must be kebab-case (e.g. 'worksheet-builder')"
            raise ValueError(msg)

    @property
    def package_name(self) -> str:
        """The package folder for this key: ``worksheet-builder`` → ``worksheet_builder``."""
        return self.key.replace("-", "_")


@dataclass
class MountReport:
    """What the registry did at startup, for the health endpoint and the logs."""

    discovered: list[str] = field(default_factory=list)
    mounted: list[str] = field(default_factory=list)
    disabled: list[str] = field(default_factory=list)
    broken: dict[str, str] = field(default_factory=dict)
    specs: dict[str, ToolSpec] = field(default_factory=dict)

    def listing(self) -> list[dict[str, object]]:
        """``GET /tools``: every discovered tool with its version and whether it is mounted."""
        return [
            {
                "key": key,
                "version": spec.version,
                "description": spec.description,
                "enabled": key in self.mounted,
            }
            for key, spec in sorted(self.specs.items())
        ]


def _package_key_from_module(name: str) -> str:
    """``app.tools.worksheet_builder`` → ``worksheet_builder``."""
    return name.rsplit(".", 1)[-1]


def discover(package: ModuleType | None = None) -> tuple[list[ToolSpec], dict[str, str]]:
    """Imports every tool package and collects its ``TOOL``.

    Returns the specs found and a map of ``{package: reason}`` for packages that could not be
    loaded. A broken tool must not take the whole engine down at boot — it is reported and skipped,
    and the health endpoint shows it, which is far easier to diagnose than a crash loop.
    """
    if package is None:
        package = importlib.import_module("app.tools")

    specs: list[ToolSpec] = []
    broken: dict[str, str] = {}

    for info in pkgutil.iter_modules(package.__path__, prefix=f"{package.__name__}."):
        if not info.ispkg:
            continue  # registry.py itself, or a stray module

        name = _package_key_from_module(info.name)
        if name.startswith("_"):
            continue  # templates, scratch folders
        try:
            module = importlib.import_module(info.name)
        except Exception as exc:
            log.exception("tool package failed to import", extra={"tool": name})
            broken[name] = f"{type(exc).__name__}: {exc}"
            continue

        spec = getattr(module, "TOOL", None)
        if spec is None:
            broken[name] = "package does not expose TOOL"
            continue
        if not isinstance(spec, ToolSpec):
            broken[name] = f"TOOL is {type(spec).__name__}, expected ToolSpec"
            continue
        # The folder is the key (``worksheet-builder`` ↔ ``worksheet_builder``): that is what
        # makes keys unique by construction and "disable tool X" unambiguous.
        if spec.package_name != name:
            broken[name] = f"TOOL.key {spec.key!r} does not match package folder {name!r}"
            continue

        specs.append(spec)

    specs.sort(key=lambda spec: spec.key)
    return specs, broken


def mount(app: FastAPI, settings: Settings, package: ModuleType | None = None) -> MountReport:
    """Discovers tools and includes the enabled ones on ``app``."""
    specs, broken = discover(package)
    report = MountReport(broken=broken)

    for spec in specs:
        report.discovered.append(spec.key)
        report.specs[spec.key] = spec

        enabled = (
            settings.all_features_enabled or spec.key in settings.enabled_features or spec.shipped
        )
        if not enabled:
            report.disabled.append(spec.key)
            continue

        app.include_router(spec.router, prefix=f"/tools/{spec.key}", tags=[spec.key])
        report.mounted.append(spec.key)

    log.info(
        "tools mounted",
        extra={
            "mounted": report.mounted,
            "disabled": report.disabled,
            "broken": sorted(report.broken),
        },
    )
    _install_index(app)
    return report


def _install_index(app: FastAPI) -> None:
    """``GET /tools`` — keys, versions and enabled state (service secret; the server relays it)."""

    @app.get("/tools", include_in_schema=False)
    async def list_tools(request: Request, _: ServiceAuth) -> dict[str, object]:
        report: MountReport = request.app.state.tools
        return {"tools": report.listing(), "broken": dict(report.broken)}
