"""Worksheet Builder — engine tool ``worksheet-builder`` (Phase 1 tool #1).

Mounted at ``/tools/worksheet-builder`` when enabled; spec in ``docs/tools/worksheet-builder.md``.
"""

from app.tools.registry import ToolSpec
from app.tools.worksheet_builder.router import router

TOOL = ToolSpec(
    key="worksheet-builder",
    version="0.1.0",
    router=router,
    description="Curriculum-aligned worksheets with verified answers, worked example and challenge",
)

__all__ = ["TOOL"]
