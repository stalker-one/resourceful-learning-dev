"""HTTP surface of ``english-hub`` (mounted at ``/tools/english-hub``), #924.

``POST /parse`` — the structure only (parts, scenes, lines), no model calls: fast and free, for an
admin to check the text was read right before paying for notes.

``POST /import`` — the full draft with notes and recaps. A play is ~25 model calls, so it runs as
a job: 202 ``{jobId}``, progress on ``/jobs/{id}/events``, the draft on ``GET /jobs/{id}``.
``?wait=true`` runs it inline (tests, small texts).

``POST /quiz`` — one quiz (#927): a 5-7 question check on one part, or the 10-15 question final.
One model call (two if it has to top up), so it answers inline.

``POST /quizzes`` — every check plus the final for a text, as a job (``?wait=true`` inline).

No database of its own: the server stores the draft and the admin's edits (#925).
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request, Response

from app.core.auth import CurrentUser
from app.core.jobs_api import JobAccepted, get_runner
from app.core.llm import LlmService, get_llm
from app.core.pipeline import PipelineResult
from app.tools.english_hub import detect, quiz, section_import, service
from app.tools.english_hub.schemas import (
    FullTextImport,
    HubQuiz,
    ImportInput,
    QuizInput,
    QuizSet,
    QuizSetInput,
)

router = APIRouter()


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": service.KEY, "version": request.app.state.tools.specs[service.KEY].version}


@router.post("/parse", response_model=FullTextImport, response_model_by_alias=True)
async def parse_only(payload: ImportInput, user: CurrentUser) -> FullTextImport:
    _ = user
    preview = payload.model_copy(update={"with_notes": False})
    result = await service.import_text(None, preview)
    return result.output


@router.post(
    "/import",
    response_model=FullTextImport | JobAccepted,
    response_model_by_alias=True,
)
async def import_text(
    request: Request,
    response: Response,
    payload: ImportInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
    wait: bool = False,
) -> FullTextImport | JobAccepted:
    if wait:
        return (await service.import_text(llm, payload)).output

    async def work(sink: Any) -> PipelineResult[FullTextImport]:
        return await service.import_text(llm, payload, sink)

    state = await get_runner(request).submit(
        service.KEY, work, request=service.summary_of(payload), user=user
    )
    response.status_code = 202
    return JobAccepted(job_id=str(state.id))


@router.post("/quiz", response_model=HubQuiz, response_model_by_alias=True)
async def write_quiz(
    payload: QuizInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> HubQuiz:
    _ = user
    return (await quiz.build_quiz(llm, payload)).output


@router.post(
    "/quizzes",
    response_model=QuizSet | JobAccepted,
    response_model_by_alias=True,
)
async def write_quizzes(
    request: Request,
    response: Response,
    payload: QuizSetInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
    wait: bool = False,
) -> QuizSet | JobAccepted:
    if wait:
        return (await quiz.build_quiz_set(llm, payload)).output

    async def work(sink: Any) -> PipelineResult[QuizSet]:
        return await quiz.build_quiz_set(llm, payload, sink)

    state = await get_runner(request).submit(
        service.KEY, work, request=quiz.set_summary(payload), user=user
    )
    response.status_code = 202
    return JobAccepted(job_id=str(state.id))


@router.post(
    "/section-import",
    response_model=section_import.SectionImport | JobAccepted,
    response_model_by_alias=True,
)
async def import_section(
    request: Request,
    response: Response,
    payload: section_import.SectionImportInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
    wait: bool = False,
) -> section_import.SectionImport | JobAccepted:
    """One section's document → that page's content (#961). A job; ``?wait=true`` inline."""
    if wait:
        return (await section_import.import_section(llm, payload)).output

    async def work(sink: Any) -> PipelineResult[section_import.SectionImport]:
        return await section_import.import_section(llm, payload, sink)

    state = await get_runner(request).submit(
        service.KEY, work, request=section_import.summary_of(payload), user=user
    )
    response.status_code = 202
    return JobAccepted(job_id=str(state.id))


@router.post("/detect", response_model=detect.Detection, response_model_by_alias=True)
async def detect_section(
    payload: detect.DetectInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> detect.Detection:
    """Which section a document is for, from its name, title and headings (#989). Inline."""
    _ = user
    return await detect.detect(llm, payload)


__all__ = ["router"]
