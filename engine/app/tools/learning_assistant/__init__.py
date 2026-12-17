"""RL Learning Assistant — engine tool ``learning-assistant`` (#1254).

Mounted at ``/tools/learning-assistant``; spec in ``docs/tools/learning-assistant.md``. The server
finds what exists on Resourceful Learning; this tool only words the reply and picks from what the
server found, so it can never invent a resource or a link.
"""

from app.tools.learning_assistant.router import router
from app.tools.registry import ToolSpec

TOOL = ToolSpec(
    key="learning-assistant",
    version="0.1.0",
    router=router,
    description="Replies for the site-wide Learning Assistant, picking only from real results",
    shipped=True,
)

__all__ = ["TOOL"]
