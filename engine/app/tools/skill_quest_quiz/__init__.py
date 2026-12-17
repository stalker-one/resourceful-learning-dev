"""Skill Quest quiz — engine tool ``skill-quest-quiz`` (#638).

Mounted at ``/tools/skill-quest-quiz`` when enabled; spec in ``docs/tools/skill-quest-quiz.md``.
"""

from app.tools.registry import ToolSpec
from app.tools.skill_quest_quiz.router import router

TOOL = ToolSpec(
    key="skill-quest-quiz",
    version="0.1.0",
    router=router,
    description="Multiple-choice questions for one Skill Quest topic, from its curriculum labels",
)

__all__ = ["TOOL"]
