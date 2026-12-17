"""Token budgets: decided before a call, never discovered from the bill.

A :class:`TokenBudget` caps what one call may consume. Tools check the prompt against it up front
(``check``) and shrink oversized context with ``fit`` — dropping whole context blocks from the
end, never cutting a block in half — so the model always sees complete objectives or chunks.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass

from app.core.llm.errors import BudgetExceededError

TokenCounter = Callable[[str], Awaitable[int]]


def estimate_tokens(text: str) -> int:
    """Cheap local estimate (≈4 characters per token) for pre-flight checks without an API call."""
    return max(1, (len(text) + 3) // 4) if text else 0


@dataclass(frozen=True, slots=True)
class TokenBudget:
    max_input_tokens: int
    max_output_tokens: int

    def check(self, prompt_tokens: int) -> None:
        if prompt_tokens > self.max_input_tokens:
            msg = (
                f"prompt is {prompt_tokens} tokens; this call allows {self.max_input_tokens}. "
                "Reduce the context or split the request."
            )
            raise BudgetExceededError(
                msg,
                details={"prompt_tokens": prompt_tokens, "max_input_tokens": self.max_input_tokens},
            )

    async def fit(
        self,
        fixed: str,
        blocks: Sequence[str],
        *,
        count: TokenCounter | None = None,
    ) -> list[str]:
        """The longest prefix of ``blocks`` that, with ``fixed``, stays within the input budget.

        ``fixed`` (instructions + the user's request) is never dropped; if it alone exceeds the
        budget, :class:`BudgetExceededError` is raised.
        """
        counter = count or _estimate_async
        used = await counter(fixed)
        self.check(used)
        kept: list[str] = []
        for block in blocks:
            cost = await counter(block)
            if used + cost > self.max_input_tokens:
                break
            kept.append(block)
            used += cost
        return kept


async def _estimate_async(text: str) -> int:
    return estimate_tokens(text)


# Sensible defaults per purpose; tools override per call when they know better.
DEFAULT_BUDGETS: dict[str, TokenBudget] = {
    # 32k, not 8k: since #398 a worksheet carries its own drawings, and one SVG is 150-300
    # tokens of markup. A seven-figure sheet overran 8k and came back as truncated JSON -
    # "the model could not produce output matching the schema" for three of five sheets in a
    # live run, which is not a bad worksheet but no worksheet at all.
    "generate": TokenBudget(max_input_tokens=24_000, max_output_tokens=32_000),
    "validate": TokenBudget(max_input_tokens=16_000, max_output_tokens=4_000),
    "critic": TokenBudget(max_input_tokens=16_000, max_output_tokens=2_000),
}
