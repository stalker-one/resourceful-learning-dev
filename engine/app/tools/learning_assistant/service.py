"""One reply from the Learning Assistant (#1254).

A single small, fast call: no thinking, a short answer. The model sees the candidates the
server's search found and may only pick from them; anything else it names is dropped here, so a
link can never be invented. Failures are left to the server, which answers without the model.
"""

from __future__ import annotations

import json
import re

from app.core.llm import CallOptions, LlmService, Message
from app.core.llm.budget import TokenBudget
from app.tools.learning_assistant.prompts import PROMPT_VERSION, system_prompt
from app.tools.learning_assistant.schemas import ModelReply, Reply, ReplyInput

KEY = "learning-assistant"

#: Picks shown as cards; more is a list, not an answer.
MAX_PICKS = 4
MAX_SEARCH_TERMS = 3
MAX_SUGGESTIONS = 3
MAX_STEPS = 3
# Low, so the same clear request ("aqa gcse maths past papers") gets the same picks each time.
REPLY_TEMPERATURE = 0.2
BUDGET = TokenBudget(max_input_tokens=6_000, max_output_tokens=900)

_STYLE = {
    "young": "STYLE young (KS1/KS2, ages 5-11)",
    "older": "STYLE older (KS3/KS4, ages 11-16)",
    None: "no style (a visitor, parent or teacher)",
}

_CATEGORY = {
    "all": "anything on the site",
    "topics": "a topic to learn (Find Topics)",
    "resources": "resources: packs, past papers, English texts (Resources)",
    "tools": "a tool or game (Tools)",
    "help": "help using the website (Get Help)",
}


def _year_number(text: str | None) -> int | None:
    match = re.search(r"\b(?:year|yr|y)\s*(\d{1,2})\b", text or "", re.IGNORECASE)
    return int(match.group(1)) if match else None


def year_fit(learner: str | None, topic: str) -> str | None:
    """Where a topic's year sits against the learner's, worked out here: the model got it wrong."""
    mine, theirs = _year_number(learner), _year_number(topic)
    if mine is None or theirs is None:
        return None
    if theirs == mine:
        return "their own year"
    if theirs < mine:
        return "an earlier year: a recap of something they may have met before"
    return "a later year: a look ahead"


def _talk(request: ReplyInput) -> str:
    """How to address this account. A visitor is sent through as a student."""
    role = (request.role or "").strip()
    if role == "parent":
        return (
            "Talk to a parent or carer about their child. Do not use the student classmate voice."
        )
    if role == "teacher":
        return (
            "Talk to a teacher, as a colleague, about their classes. "
            "Do not use the student classmate voice."
        )
    if role in {"school_admin", "platform_admin", "admin"}:
        return "Talk to a school leader about their school. Do not use the student classmate voice."
    return f"Talk in {_STYLE[request.style]}."


def _prompt(request: ReplyInput) -> str:
    candidates = []
    for c in request.candidates:
        fit = year_fit(request.year_group, c.year_group) if c.year_group else None
        candidates.append(
            {
                "id": c.id,
                "kind": c.kind,
                "title": c.title,
                **({"about": c.subtitle} if c.subtitle else {}),
                **({"subject": c.subject} if c.subject else {}),
                **({"year": c.year_group} if c.year_group else {}),
                **({"yearFit": fit} if fit else {}),
            }
        )
    who = ", ".join(
        part
        for part in (
            request.year_group and f"in {request.year_group}",
            request.role and request.role != "student" and f"a {request.role.replace('_', ' ')}",
        )
        if part
    )
    return (
        f"The person is {who or 'a visitor (year group unknown)'}. "
        f"They are looking for {_CATEGORY[request.category]}.\n"
        f"{_talk(request)}\n"
        f"Round {request.round}.\n\n"
        f"CANDIDATES (the only things you may recommend):\n"
        f"{json.dumps(candidates, ensure_ascii=False) if candidates else '[] (none found)'}\n\n"
        f"Their message: {request.message}"
    )


def _clean(text: str, limit: int) -> str:
    # Plain text only: the panel shows no markdown, and a model's link would bypass the cards.
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"[*_`#>]+", "", text)
    return re.sub(r"\s+", " ", text).strip()[:limit]


# Subjects RL does not teach. A sentence that names one is dropped unless a candidate does.
_INVENTED = re.compile(r"\b(computing|computer science|ict)\b", re.IGNORECASE)


def _drop_invented(text: str, blob: str) -> str:
    if _INVENTED.search(blob):
        return text
    kept = [
        part for part in re.split(r"(?<=[.!?])\s+", text) if part and not _INVENTED.search(part)
    ]
    return " ".join(kept).strip()


async def reply(llm: LlmService, request: ReplyInput) -> Reply:
    messages = [Message("system", system_prompt(request.style, request.role))]
    messages += [Message(t.role, t.text) for t in request.history[-6:]]
    messages.append(Message("user", _prompt(request)))
    result = await llm.generate_structured(
        ModelReply,
        messages,
        tool=KEY,
        budget=BUDGET,
        options=CallOptions(
            temperature=REPLY_TEMPERATURE, thinking_budget=0, tags={"prompt": PROMPT_VERSION}
        ),
    )
    answer = result.value
    known = {c.id for c in request.candidates}
    picks = list(dict.fromkeys(p for p in answer.picks if p in known))[:MAX_PICKS]
    terms = (
        []
        if request.round == 2 or picks
        else [t.strip() for t in answer.search_terms if t.strip()][:MAX_SEARCH_TERMS]
    )
    known_text = " ".join(f"{c.title} {c.subject} {c.subtitle}" for c in request.candidates)
    reply_text = _drop_invented(_clean(answer.reply, 700), known_text)
    if not reply_text:
        reply_text = (
            "Here's what I found." if picks else "I couldn't find that on Resourceful Learning."
        )
    follow = _drop_invented(_clean(answer.follow_up, 160), known_text) if answer.follow_up else ""
    tip = _drop_invented(_clean(answer.tip, 200), known_text) if answer.tip else ""
    return Reply(
        reply=reply_text,
        picks=picks,
        search_terms=terms,
        follow_up=follow or None,
        offer_request=answer.offer_request,
        suggestions=[
            s for s in (_drop_invented(_clean(s, 40), known_text) for s in answer.suggestions) if s
        ][:MAX_SUGGESTIONS],
        steps=[s for s in (_drop_invented(_clean(s, 120), known_text) for s in answer.steps) if s][
            :MAX_STEPS
        ],
        tip=tip or None,
        show_menu=answer.show_menu and not picks,
    )
