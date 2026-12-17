"""Revision Roulette — engine tool ``revision-roulette`` (Sprint 5, tools wave 2).

Mounted at ``/tools/revision-roulette`` when enabled; spec in ``docs/tools/revision-roulette.md``.
"""

from app.tools.registry import ToolSpec
from app.tools.revision_roulette.router import router

TOOL = ToolSpec(
    key="revision-roulette",
    version="0.1.0",
    router=router,
    description="Weighted topic pick with a micro-task that fits the time, from the hub mirror",
)

__all__ = ["TOOL"]
