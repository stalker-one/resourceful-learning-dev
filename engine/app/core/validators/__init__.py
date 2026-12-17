"""Shared validators every tool composes into its ``validate`` step (ADR-0006).

Each function takes the tool's items mapped to :class:`~app.core.pipeline.types.Item` and returns
findings; tools decide the order and which are blocking for them. Deterministic checks are cheap
and run first; :func:`critic` costs a model call and runs last.
"""

from __future__ import annotations

from app.core.validators.critic import critic
from app.core.validators.curriculum import curriculum_alignment
from app.core.validators.distribution import difficulty_distribution, marks_total
from app.core.validators.duplicates import near_duplicates
from app.core.validators.maths import maths_answers
from app.core.validators.mcq import mcq_options
from app.core.validators.reading_age import reading_age
from app.core.validators.safety import safety

__all__ = [
    "critic",
    "curriculum_alignment",
    "difficulty_distribution",
    "marks_total",
    "maths_answers",
    "mcq_options",
    "near_duplicates",
    "reading_age",
    "safety",
]
