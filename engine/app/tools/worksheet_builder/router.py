"""HTTP surface of ``worksheet-builder`` (mounted at ``/tools/worksheet-builder``).

``POST /generate`` runs the pipeline as a job (202 ``{jobId}``; progress on ``/jobs/{id}/events``,
the ``done`` event carries the finished document) or inline with ``?wait=true``; the document is
saved to ``worksheet_documents`` either way. ``GET /{id}`` returns a saved document,
``GET /{id}/pdf?answers=0|1`` the printed worksheet or answer sheet (cached on disk) and
``GET /{id}/html`` the same page as HTML for previews.

``POST /preview`` renders the sample worksheet for a key stage with a school's template, so
the template builder (#200) can show what a change does without generating anything.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import FileResponse, HTMLResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import CurrentUser
from app.core.db import get_database, get_session
from app.core.errors import EngineError, NotFoundError
from app.core.jobs_api import JobAccepted, JobForbiddenError, get_runner
from app.core.llm import LlmService, get_llm
from app.core.pipeline import PipelineResult, RunOptions, run
from app.core.render import PdfCache, WorksheetTemplate, catalogue, parse_template
from app.core.render.imagery import build_resolver
from app.core.render.imagery.cover import build_cover_source, cover_subject
from app.core.schemas.question import CamelModel
from app.core.settings import Settings, get_settings
from app.tools.worksheet_builder import pictures, render, service
from app.tools.worksheet_builder.models import WorksheetRow
from app.tools.worksheet_builder.samples import sample_for, sample_key_stages
from app.tools.worksheet_builder.schemas import WorksheetDocument, WorksheetInput

log = logging.getLogger(__name__)


async def cover_key_for(settings: Any, context: Any) -> str | None:
    """The key of this topic's cover, generating it the first time anybody asks (#984).

    Keyed on the topic rather than the sheet, so two teachers asking for the same Year 4 topic
    share one picture and one generation. Returns None for every failure there is; the client
    falls back to the drawn motif and nobody sees a hole.
    """
    key = getattr(settings, "gemini_api_key", None)
    if key is None or not getattr(settings, "pictures_enabled", False):
        return None

    from google import genai

    source = build_cover_source(settings, genai.Client(api_key=key.get_secret_value()))
    if source is None:
        return None
    subject = cover_subject(context.topic_name, context.subject_name)
    path = await source.ensure(subject, context=context.subject_name)
    return source.key_for(subject) if path is not None else None

router = APIRouter()



class WorksheetCurriculumError(EngineError):
    status_code = 422
    code = "WORKSHEET_INVALID_CURRICULUM"


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": service.KEY, "version": request.app.state.tools.specs[service.KEY].version}


@router.get("/blocks")
async def blocks(user: CurrentUser) -> dict[str, list[dict[str, str]]]:
    """The twelve blocks a worksheet is made of, in the order they appear down a sheet (#222).

    One catalogue, served rather than copied: the template designer draws its palette from this,
    so a block added here shows up there without a second list to keep in step.
    """
    _ = user
    return {"blocks": catalogue()}


@router.post(
    "/generate",
    response_model=WorksheetDocument | JobAccepted,
    response_model_by_alias=True,
)
async def generate(
    request: Request,
    response: Response,
    payload: WorksheetInput,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    llm: Annotated[LlmService, Depends(get_llm)],
    settings: Annotated[Settings, Depends(get_settings)],
    wait: bool = False,
) -> WorksheetDocument | JobAccepted:
    # The curriculum's own resources reach generation from the mirror, not from a live hub call
    # (#399), so the tool needs nothing but the session it already has.
    tool = service.WorksheetTool(user=user)
    problems = await tool.alignment(session, payload)
    if problems:
        raise WorksheetCurriculumError(
            "The requested curriculum position is not in the mirror",
            details={"findings": [f.model_dump() for f in problems]},
        )
    metrics = request.app.state.metrics
    document_id = uuid.uuid4()

    async def produce(db_session: AsyncSession, sink: Any) -> WorksheetDocument:
        result: PipelineResult[Any] = await run(
            tool,
            payload,
            session=db_session,
            llm=llm,
            metrics=metrics,
            options=RunOptions(user=user, on_event=sink),
        )
        context = await tool.build_context(db_session, payload)
        # Pictures are resolved after the questions are written and validated (#402), so a
        # slow or missing image library costs a picture and never a worksheet.
        #
        # Guarded here as well as inside `illustrate`, because the first version of this was
        # not: one wrong attribute name on the line below raised before the function with all
        # the careful error handling in it was ever entered, and every worksheet on production
        # failed with INTERNAL_ERROR. Illustration is a decoration on a finished sheet; no
        # mistake in it gets to destroy the sheet.
        try:
            await pictures.illustrate(
                result.output,
                build_resolver(settings),
                context=f"{payload.curriculum.key_stage} {context.topic_name}",
                concurrency=settings.picture_concurrency,
            )
        except Exception:  # the sheet is already written and valid; print it
            log.exception("illustration failed; printing the sheet without pictures")
        document = service.finalize(
            result,
            payload,
            context,
            model=llm.model_for("generate"),
            document_id=document_id,
            concepts=tool.concepts,
            concept=tool.concept,
        )
        # The picture this sheet is recognised by in a list (#984). Generated once per topic and
        # shared by every sheet on it, and wrapped in the same promise the illustration is: a
        # cover is a decoration on a finished sheet, and nothing about it may destroy the sheet.
        try:
            document.meta.cover_key = await cover_key_for(settings, context)
        except Exception:  # pragma: no cover - a cover is never worth failing a sheet for
            log.exception("cover generation failed; the sheet keeps its drawn motif")
        await service.save(db_session, document, payload, user)
        return document

    if wait:
        return await produce(session, _noop)

    async def work(sink: Any) -> Any:
        async with get_database(request).session() as db_session:
            document = await produce(db_session, sink)
        return _DocumentResult(document)

    state = await get_runner(request).submit(
        service.KEY, work, request=payload.model_dump(mode="json", by_alias=True), user=user
    )
    response.status_code = 202
    return JobAccepted(job_id=str(state.id))


async def _owned_row(session: AsyncSession, document_id: str, user: Any) -> WorksheetRow:
    try:
        identity = uuid.UUID(document_id)
    except ValueError as exc:
        raise NotFoundError("Worksheet not found") from exc
    row = await service.load(session, identity)
    if row is None:
        raise NotFoundError("Worksheet not found")
    if row.user_id not in (None, user.user_id) and user.role != "platform_admin":
        raise JobForbiddenError("This worksheet belongs to another user")
    return row


@router.get("/{document_id}", response_model=WorksheetDocument, response_model_by_alias=True)
async def get_document(
    document_id: str,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> Any:
    row = await _owned_row(session, document_id, user)
    return row.document


Theme = Literal["printer_friendly", "colourful"]


@router.get("/{document_id}/html", response_class=HTMLResponse)
async def get_document_html(
    document_id: str,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    answers: bool = False,
    hints: bool = False,
    theme: Annotated[Theme | None, Query()] = None,
) -> HTMLResponse:
    """The printed page as HTML, and in ``X-Page-Count`` how many pages it prints as (#298).

    The count travels with the page rather than on an endpoint of its own because it is a fact
    about this exact rendering — these answers, this theme, this template — and a second request
    could only answer for a different one.
    """
    row = await _owned_row(session, document_id, user)
    request = dict(row.request)
    template = parse_template(request.get("template"))
    chosen = render.theme_for(dict(row.document), request, theme)
    html, pages = await asyncio.to_thread(
        render.render_html_and_count,
        dict(row.document),
        answers=answers,
        theme=chosen,
        hints=hints,
        template=template,
        base_url=settings.asset_base_url,
    )
    headers = {} if pages is None else {"X-Page-Count": str(pages)}
    return HTMLResponse(html, headers=headers)


@router.get("/{document_id}/pdf")
async def get_document_pdf(
    document_id: str,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    answers: bool = False,
    hints: bool = False,
    theme: Annotated[Theme | None, Query()] = None,
    download: bool = True,
) -> FileResponse:
    row = await _owned_row(session, document_id, user)
    document = dict(row.document)
    request = dict(row.request)
    template = parse_template(request.get("template"))
    chosen = render.theme_for(document, request, theme)
    cache = PdfCache(settings.media_dir / "render" / "worksheets")
    path, cached = await asyncio.to_thread(
        render.render_pdf,
        cache,
        document,
        answers=answers,
        theme=chosen,
        hints=hints,
        template=template,
        base_url=settings.asset_base_url,
    )
    name = render.filename(document, answers=answers)
    return FileResponse(
        path,
        media_type="application/pdf",
        filename=name if download else None,
        content_disposition_type="attachment" if download else "inline",
        headers={"X-Cache": "HIT" if cached else "MISS", "Cache-Control": "private, max-age=3600"},
    )


class TemplatePreview(CamelModel):
    """What the template builder asks for: a key stage, and the template being edited."""

    key_stage: str = "KS3"
    theme: Theme = "colourful"
    answers: bool = False
    template: WorksheetTemplate | None = None


@router.get("/preview/key-stages")
async def preview_key_stages(user: CurrentUser) -> dict[str, list[str]]:
    """The key stages a template can be previewed against (one sample worksheet each)."""
    _ = user
    return {"keyStages": sample_key_stages()}


@router.post("/preview")
async def preview_template(
    body: TemplatePreview,
    user: CurrentUser,
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    """The sample worksheet for a key stage, rendered with the template being edited (#200).

    Nothing is stored and nothing is generated: this is the same renderer the real sheet uses,
    pointed at a sample document, so what the editor shows is what will print — down to
    ``pages``, which says how many sheets the arrangement in hand comes to (#298).
    """
    _ = user
    document = sample_for(body.key_stage, body.template)
    html, pages = await asyncio.to_thread(
        render.render_html_and_count,
        document,
        answers=body.answers,
        theme=body.theme,
        hints=False,
        template=body.template,
        base_url=settings.asset_base_url,
    )
    return {"html": html, "keyStage": document["meta"]["keyStage"], "pages": pages}


async def _noop(_: Any) -> None:
    return None


class _DocumentResult:
    """What the job's ``done`` event carries: the finished document under ``result``."""

    def __init__(self, document: WorksheetDocument) -> None:
        self.document = document

    def as_dict(self) -> dict[str, Any]:
        return {"document": self.document.model_dump(mode="json", by_alias=True)}


__all__ = ["router"]
