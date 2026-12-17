"""English Learning Hub — engine tool ``english-hub`` (#924).

Mounted at ``/tools/english-hub`` when enabled; spec in ``docs/tools/english-hub.md``. Imports a
set text (a play or a novel) into the hub's full-text shape with AI-drafted notes for an admin to
review.
"""

from app.tools.english_hub.router import router
from app.tools.registry import ToolSpec

TOOL = ToolSpec(
    key="english-hub",
    version="0.1.0",
    router=router,
    description="Imports a set text into parts, scenes and lines with drafted notes and recaps",
    # The English Hub is a shipped page (the server keeps `english-hub` on regardless of the
    # allowlist), so its import and quizzes must not depend on FEATURES_ENABLED either.
    shipped=True,
)

__all__ = ["TOOL"]
