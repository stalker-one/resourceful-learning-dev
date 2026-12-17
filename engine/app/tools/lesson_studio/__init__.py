"""LessonStudio — engine tool ``lesson-studio`` (teacher planning studio, #1234-#1241).

Mounted at ``/tools/lesson-studio`` when enabled; spec in ``docs/tools/lesson-studio.md``. The
gateway owns every teacher record (MongoDB); this tool only turns words into structured drafts.
"""

from app.tools.lesson_studio.router import router
from app.tools.registry import ToolSpec

TOOL = ToolSpec(
    key="lesson-studio",
    version="0.1.0",
    router=router,
    description="Teacher planning: class notes, lesson goals and plans, schemes and templates",
)

__all__ = ["TOOL"]
