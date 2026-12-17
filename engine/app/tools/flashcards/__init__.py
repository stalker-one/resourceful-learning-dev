"""Smart Flashcards — engine tool ``flashcards`` (#129).

Mounted at ``/tools/flashcards`` when enabled; spec in ``docs/tools/smart-flashcards.md``.
"""

from app.tools.flashcards.router import router
from app.tools.registry import ToolSpec

TOOL = ToolSpec(
    key="flashcards",
    version="0.1.0",
    router=router,
    description="A deck of recall cards written for one curriculum topic, with drawn visuals",
)

__all__ = ["TOOL"]
