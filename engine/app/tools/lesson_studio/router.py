"""HTTP surface of ``lesson-studio`` (mounted at ``/tools/lesson-studio``).

Stateless: the gateway sends what the teacher typed or saved and stores the answer itself.
The full lesson (#1237) runs as a job: 202 ``{jobId}``, progress and the lesson on
``/jobs/{id}/events``; ``?wait=true`` answers inline (tests, and engines without a database).
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.auth import CurrentUser
from app.core.jobs_api import JobAccepted, get_runner
from app.core.llm import LlmService, get_llm
from app.tools.lesson_studio import (
    formats,
    outline,
    planner,
    schemes,
    service,
    sol,
    templates,
)
from app.tools.lesson_studio.schemas import (
    AdaptInput,
    AnalysedTemplate,
    ExampleText,
    ExportedFile,
    ExportInput,
    FilledTemplate,
    FillInput,
    GeneratedLesson,
    GenerateLessonInput,
    GoalSuggestions,
    LayoutPreviewInput,
    LessonPlan,
    OrganiseClassInput,
    OrganisedClass,
    RegenerateInput,
    RegenerateWeekInput,
    RenderInput,
    SchemeExportInput,
    SchemeInput,
    SchemePlan,
    SchemeWeek,
    ShapedLesson,
    ShapeInput,
    SolAnalysis,
    SolRenderInput,
    SuggestGoalsInput,
    TemplateFile,
    TemplateOutline,
)

router = APIRouter()


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": service.KEY, "version": request.app.state.tools.specs[service.KEY].version}


@router.post("/organise-class", response_model=OrganisedClass, response_model_by_alias=True)
async def organise_class(
    payload: OrganiseClassInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> OrganisedClass:
    """Slide 31b: the teacher's notes sorted into fields they confirm, never added to."""
    return await service.organise_class(llm, payload)


@router.post("/suggest-goals", response_model=GoalSuggestions, response_model_by_alias=True)
async def suggest_goals(
    payload: SuggestGoalsInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> GoalSuggestions:
    """Slide 17: three measurable goals, improving the teacher's own when they wrote one."""
    return await planner.suggest_goals(llm, payload)


@router.post("/shape-lesson", response_model=ShapedLesson, response_model_by_alias=True)
async def shape_lesson(
    payload: ShapeInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> ShapedLesson:
    """Slide 19: the teacher's structure and notes, optimised and timed to the lesson."""
    return await planner.shape_lesson(llm, payload)


@router.post("/generate-lesson", response_model=None)
async def generate_lesson(
    payload: GenerateLessonInput,
    request: Request,
    response: Response,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
    wait: Annotated[bool, Query()] = False,
) -> GeneratedLesson | JobAccepted:
    """Slides 21 and 43: the whole lesson, checked by the QA pass before anyone sees it."""
    if wait:
        return (await planner.generate_lesson(llm, payload)).lesson

    async def work(sink: Any) -> Any:
        return await planner.generate_lesson(llm, payload, sink)

    state = await get_runner(request).submit(
        service.KEY, work, request=payload.model_dump(mode="json", by_alias=True), user=user
    )
    response.status_code = 202
    return JobAccepted(job_id=str(state.id))


@router.post("/regenerate-section", response_model=LessonPlan, response_model_by_alias=True)
async def regenerate_section(
    payload: RegenerateInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> LessonPlan:
    """Slide 21: one tab rewritten; the rest of the lesson comes back untouched."""
    return await planner.regenerate_section(llm, payload)


@router.post("/adapt-lesson", response_model=LessonPlan, response_model_by_alias=True)
async def adapt_lesson(
    payload: AdaptInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> LessonPlan:
    """My Lessons (#1238): the lesson re-planned for another class's profile."""
    return await planner.adapt_lesson(llm, payload)


@router.post("/export-lesson", response_model=ExportedFile, response_model_by_alias=True)
async def export_lesson(payload: ExportInput, user: CurrentUser) -> ExportedFile:
    """My Lessons (#1238, #1304): the saved lesson as Word, slides or PDF, base64 in JSON."""
    return formats.export_lesson(payload)


@router.post("/analyse-template", response_model=AnalysedTemplate, response_model_by_alias=True)
async def analyse_template(
    payload: TemplateFile,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> AnalysedTemplate:
    """Templates (#1239), prompt 1: every piece of text in the file, and which ones to fill."""
    return await templates.analyse_template(llm, payload)


@router.post("/fill-template", response_model=FilledTemplate, response_model_by_alias=True)
async def fill_template(
    payload: FillInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> FilledTemplate:
    """Templates (#1239), prompt 2: the saved lesson written into the confirmed fields."""
    return await templates.fill_template(llm, payload)


@router.post("/render-template", response_model=ExportedFile, response_model_by_alias=True)
async def render_template(payload: RenderInput, user: CurrentUser) -> ExportedFile:
    """Templates (#1239): the checked values written into the school's original file."""
    return templates.render_template(payload)


@router.post("/preview-template", response_model=TemplateOutline, response_model_by_alias=True)
async def preview_template(payload: TemplateFile, user: CurrentUser) -> TemplateOutline:
    """Templates (#1262): what an uploaded file holds, in order, to preview without Word."""
    return outline.outline_file(payload)


@router.post("/preview-layout", response_model=TemplateOutline, response_model_by_alias=True)
async def preview_layout(payload: LayoutPreviewInput, user: CurrentUser) -> TemplateOutline:
    """Templates (#1262): a built-in layout filled with the sample lesson, as an outline."""
    return outline.outline_layout(payload)


@router.post("/analyse-sol-template", response_model=SolAnalysis, response_model_by_alias=True)
async def analyse_sol_template(payload: TemplateFile, user: CurrentUser) -> SolAnalysis:
    """SOL templates (#1267): the week table in a school's Word file and what fills each column."""
    return sol.analyse_sol_template(payload)


@router.post("/render-sol-template", response_model=ExportedFile, response_model_by_alias=True)
async def render_sol_template(payload: SolRenderInput, user: CurrentUser) -> ExportedFile:
    """SOL templates (#1267): a scheme written into the school's table, one row per week."""
    return sol.render_sol_template(payload)


@router.post("/export-scheme", response_model=ExportedFile, response_model_by_alias=True)
async def export_scheme(payload: SchemeExportInput, user: CurrentUser) -> ExportedFile:
    """Schemes of Learning (#1267): a scheme as a Word file in the standard layout."""
    return sol.export_scheme(payload)


@router.post("/read-example", response_model=ExampleText, response_model_by_alias=True)
async def read_example(payload: TemplateFile, user: CurrentUser) -> ExampleText:
    """Templates (#1262): a filled-in example plan as text, for the fill prompt."""
    return outline.example_text(payload)


@router.post("/plan-scheme", response_model=SchemePlan, response_model_by_alias=True)
async def plan_scheme(
    payload: SchemeInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> SchemePlan:
    """Schemes of Learning (#1240): the term planned week by week."""
    return await schemes.plan_scheme(llm, payload)


@router.post("/regenerate-week", response_model=SchemeWeek, response_model_by_alias=True)
async def regenerate_week(
    payload: RegenerateWeekInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> SchemeWeek:
    """Schemes of Learning (#1240): one week rewritten in the light of the others."""
    return await schemes.regenerate_week(llm, payload)
