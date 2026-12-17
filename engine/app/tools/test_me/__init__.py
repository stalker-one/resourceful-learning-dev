"""Test Me in 5 — engine tool ``test-me`` (Phase 1 tool #3).

Mounted at ``/tools/test-me`` when enabled; spec in ``docs/tools/test-me-in-5.md``.
"""

from app.tools.registry import ToolSpec
from app.tools.test_me.router import router

TOOL = ToolSpec(
    key="test-me",
    version="0.1.0",
    router=router,
    description="Five rapid questions from a cached topic pool, with verified answers",
)

__all__ = ["TOOL"]
