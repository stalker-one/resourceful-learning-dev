import { ApiRequestError, apiRequest, downloadBlob, fetchBlob } from '../../core/api';
import type {
  ClassInput,
  ClassSuggestion,
  ClassView,
  DayLayout,
  EvaluationInput,
  EvaluationLists,
  EvaluationRow,
  LessonFill,
  LessonFormat,
  LessonPatch,
  LessonState,
  LessonSummary,
  LessonView,
  Occurrence,
  PlanTab,
  ProfileInput,
  SampleFill,
  SchemeDetails,
  SchemePatch,
  SchemeSummary,
  SchemeView,
  SlotInput,
  SlotView,
  SolTemplate,
  StandardRef,
  TeachingProfile,
  TemplateDefaults,
  TemplateList,
  TemplateOutline,
  TemplatePatch,
  TemplateView,
  TodaySummary,
} from './types';

export const BASE = '/api/lesson-studio';

/** `/api/lesson-studio/<parts…>` with every part encoded. */
export const at = (...parts: string[]) => [BASE, ...parts.map(encodeURIComponent)].join('/');

export const send = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const getToday = (date?: string) =>
  apiRequest<TodaySummary>(`${at('today')}${date ? `?date=${encodeURIComponent(date)}` : ''}`);

export const getProfile = () => apiRequest<TeachingProfile>(at('profile'));

export const saveProfile = (input: ProfileInput) => apiRequest<TeachingProfile>(at('profile'), send('PUT', input));

export const listClasses = (view: 'active' | 'archived' | 'all' = 'active') =>
  apiRequest<{ classes: ClassView[] }>(`${at('classes')}?view=${view}`).then((body) => body.classes);

export const getClass = (id: string) => apiRequest<ClassView>(at('classes', id));

export const createClass = (input: ClassInput) => apiRequest<ClassView>(at('classes'), send('POST', input));

export const updateClass = (id: string, input: ClassInput) => apiRequest<ClassView>(at('classes', id), send('PUT', input));

export const archiveClass = (id: string, archived: boolean) =>
  apiRequest<ClassView>(at('classes', id), send('PATCH', { archived }));

export const deleteClass = (id: string) => apiRequest<void>(at('classes', id), send('DELETE'));

export const organiseClass = (input: { notes: string; subject: string; yearGroup: string; needOptions: string[] }) =>
  apiRequest<{ suggestions: ClassSuggestion[] }>(at('classes', 'organise'), send('POST', input)).then((body) => body.suggestions);

export const listSlots = () => apiRequest<{ slots: SlotView[] }>(at('slots')).then((body) => body.slots);

export const createSlot = (input: SlotInput) => apiRequest<SlotView>(at('slots'), send('POST', input));

export const updateSlot = (id: string, input: SlotInput) => apiRequest<SlotView>(at('slots', id), send('PUT', input));

export const deleteSlot = (id: string) => apiRequest<void>(at('slots', id), send('DELETE'));

export const getDayLayout = () => apiRequest<{ layout: DayLayout | null }>(at('day-layout')).then((body) => body.layout);

export const saveDayLayout = (layout: DayLayout) => apiRequest<{ layout: DayLayout }>(at('day-layout'), send('PUT', layout)).then((body) => body.layout);

export const getTimetable = (from: string, to: string) =>
  apiRequest<{ from: string; to: string; occurrences: Occurrence[] }>(
    `${at('timetable')}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  ).then((body) => body.occurrences);

// --- Lesson planner (#1237) ----------------------------------------------------------------------

export type LessonListView = 'active' | 'archived' | 'all';

export const listLessons = (filter: { classId?: string; status?: LessonState; view?: LessonListView } = {}) => {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => Boolean(value)) as Array<[string, string]>).toString();
  return apiRequest<{ lessons: LessonSummary[] }>(`${at('lessons')}${query ? `?${query}` : ''}`).then((body) => body.lessons);
};

export const createLesson = (input: { classId: string; slotId?: string; date?: string; topic?: string }) =>
  apiRequest<LessonView>(at('lessons'), send('POST', input));

export const getLesson = (id: string) => apiRequest<LessonView>(at('lessons', id));

export const patchLesson = (id: string, patch: LessonPatch) => apiRequest<LessonView>(at('lessons', id), send('PATCH', patch));

export const deleteLesson = (id: string) => apiRequest<void>(at('lessons', id), send('DELETE'));

export const suggestGoals = (id: string, currentGoal: string) =>
  apiRequest<{ goals: string[]; standards: StandardRef[] }>(at('lessons', id, 'goals'), send('POST', { currentGoal }));

export const shapeLesson = (id: string) => apiRequest<LessonView>(at('lessons', id, 'shape'), send('POST'));

export const generateLesson = (id: string) => apiRequest<LessonView>(at('lessons', id, 'generate'), send('POST'));

export const lessonEventsUrl = (id: string) => at('lessons', id, 'events');

export const regenerateSection = (id: string, section: PlanTab, instructions: string) =>
  apiRequest<LessonView>(at('lessons', id, 'regenerate'), send('POST', { section, instructions }));

// --- My Lessons (#1238) ---------------------------------------------------------------------------

export const duplicateLesson = (id: string) => apiRequest<LessonView>(at('lessons', id, 'duplicate'), send('POST'));

export const adaptLesson = (id: string, classId: string) => apiRequest<LessonView>(at('lessons', id, 'adapt'), send('POST', { classId }));

export const lessonDownloadUrl = (id: string, layout?: string, format?: LessonFormat) => {
  const query = new URLSearchParams();
  if (layout) query.set('layout', layout);
  if (format && format !== 'docx') query.set('format', format);
  const search = query.toString();
  return `${at('lessons', id, 'download')}${search ? `?${search}` : ''}`;
};

/**
 * The saved lesson as a Word file in one of the built-in layouts (the teacher's default when no
 * layout is given), named like the server's (`title-date.docx`).
 */
export const downloadLesson = (id: string, filename: string, layout?: string) => downloadBlob(lessonDownloadUrl(id, layout), filename);
/** The same Word file `downloadLesson` saves, held by the page to show it (#1303). */
export const lessonFile = (id: string, layout?: string, format?: LessonFormat) => fetchBlob(lessonDownloadUrl(id, layout, format));

/** Template view (#1285): the saved lesson in a built-in layout, read back in order. */
export const previewLesson = (id: string, layout?: string) =>
  apiRequest<TemplateOutline & { layout: string }>(`${at('lessons', id, 'preview')}${layout ? `?layout=${encodeURIComponent(layout)}` : ''}`);

// Templates (#1239)

const postJson = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const listTemplates = () => apiRequest<TemplateList>(at('templates'));

export const getTemplate = (id: string) => apiRequest<TemplateView>(at('templates', id));

async function postFile<T = TemplateView>(url: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(url, { method: 'POST', body: form, credentials: 'include' });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new ApiRequestError(response.status, {
      code: error?.code ?? 'TEMPLATE_UPLOAD_FAILED',
      message: error?.message ?? 'We could not read that file',
    });
  }
  return (await response.json()) as T;
}

/** Sends the file for the AI to read; it comes back as a draft to check. */
export const uploadTemplate = (file: File) => postFile(at('templates'), file);

/** A plan the school filled in with this template: the AI matches its standard (#1262). */
export const uploadExample = (id: string, file: File) => postFile(at('templates', id, 'example'), file);

export const removeExample = (id: string) => apiRequest<TemplateView>(at('templates', id, 'example'), send('DELETE'));

/** A built-in layout filled with the sample lesson, read back in order. */
export const previewBuiltIn = (layout: string) => apiRequest<TemplateOutline>(at('templates', 'builtin', layout, 'preview'));

/** What an uploaded template holds, in order. */
export const previewTemplate = (id: string) => apiRequest<TemplateOutline>(at('templates', id, 'preview'));

/** The template exactly as it was uploaded. */
export const downloadTemplateFile = (id: string, filename: string) => downloadBlob(at('templates', id, 'file'), filename);

export const patchTemplate = (id: string, patch: TemplatePatch) => apiRequest<TemplateView>(at('templates', id), send('PATCH', patch));

export const deleteTemplate = (id: string) => apiRequest<void>(at('templates', id), send('DELETE'));

export const setDefaultTemplate = (templateId: string, scope: 'me' | 'school' = 'me') =>
  apiRequest<TemplateDefaults>(at('templates', 'default'), send('PUT', { templateId, scope }));

/** The template filled from one of the teacher's lessons (their latest when none is given), or the sample lesson. */
export const sampleTemplate = (id: string, lessonId?: string) =>
  apiRequest<SampleFill>(at('templates', id, 'sample'), send('POST', lessonId ? { lessonId } : {}));

export const downloadSample = (id: string, fill: Pick<SampleFill, 'values' | 'copies'>, filename: string) =>
  downloadBlob(at('templates', id, 'sample-file'), filename, postJson({ values: fill.values, copies: fill.copies }));

/** The lesson written into a template, for the teacher to check before the download. */
export const fillLesson = (id: string, templateId: string) => apiRequest<LessonFill>(at('lessons', id, 'fill'), send('POST', { templateId }));

export const exportLesson = (
  id: string,
  templateId: string,
  fill: { values: Array<{ id: string; text: string }>; copies: number[] },
  filename: string,
) => downloadBlob(at('lessons', id, 'export'), filename, postJson({ templateId, values: fill.values, copies: fill.copies }));

// Scheme of learning templates and downloads (#1267)

export const listSolTemplates = () => apiRequest<{ templates: SolTemplate[] }>(at('sol-templates')).then((body) => body.templates);

/** Sends a Word SOL; the engine finds its week table and matches each column by its heading. */
export const uploadSolTemplate = (file: File) => postFile<SolTemplate>(at('sol-templates'), file);

export const previewSolTemplate = (id: string) => apiRequest<TemplateOutline>(at('sol-templates', id, 'preview'));

export const downloadSolTemplateFile = (id: string, filename: string) => downloadBlob(at('sol-templates', id, 'file'), filename);

export const deleteSolTemplate = (id: string) => apiRequest<void>(at('sol-templates', id), send('DELETE'));

/** The scheme as Word: the standard layout (`templateId` '') or one of the teacher's SOL templates. */
export const downloadScheme = (id: string, templateId: string, filename: string) =>
  downloadBlob(at('schemes', id, 'download'), filename, postJson({ templateId }));

// Schemes of Learning (#1240)

export const listSchemes = (view: 'active' | 'archived' | 'all' = 'active') =>
  apiRequest<{ schemes: SchemeSummary[] }>(`${at('schemes')}?view=${view}`).then((body) => body.schemes);

export const createScheme = (input: SchemeDetails & { classId: string }) => apiRequest<SchemeView>(at('schemes'), send('POST', input));

export const getScheme = (id: string) => apiRequest<SchemeView>(at('schemes', id));

export const patchScheme = (id: string, patch: SchemePatch) => apiRequest<SchemeView>(at('schemes', id), send('PATCH', patch));

export const deleteScheme = (id: string) => apiRequest<void>(at('schemes', id), send('DELETE'));

/** The AI plans every week; takes up to a minute or so. */
export const generateScheme = (id: string) => apiRequest<SchemeView>(at('schemes', id, 'generate'), send('POST'));

export const regenerateWeek = (id: string, week: number, instruction = '') =>
  apiRequest<SchemeView>(at('schemes', id, 'weeks', String(week), 'regenerate'), send('POST', { instruction }));

/** A Lesson Planner draft for one of the week's lessons (the existing one if it was made before). */
export const planSchemeLesson = (id: string, week: number, index: number) =>
  apiRequest<{ lesson: LessonView; scheme: SchemeView }>(at('schemes', id, 'weeks', String(week), 'lessons'), send('POST', { index }));

// Lesson Evaluations (#1241)

export const listEvaluations = (filter: { classId?: string; q?: string } = {}) => {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => Boolean(value)) as Array<[string, string]>).toString();
  return apiRequest<EvaluationLists>(`${at('evaluations')}${query ? `?${query}` : ''}`);
};

/** Records (or changes) the reflection; the lesson becomes taught. */
export const saveEvaluation = (lessonId: string, input: EvaluationInput) => apiRequest<EvaluationRow>(at('lessons', lessonId, 'evaluation'), send('PUT', input));

export const deleteEvaluation = (lessonId: string) => apiRequest<void>(at('lessons', lessonId, 'evaluation'), send('DELETE'));

/** The lesson written into a school template, as the file `exportLesson` saves (#1303). */
export const exportLessonFile = (id: string, templateId: string, fill: { values: Array<{ id: string; text: string }>; copies: number[] }) =>
  fetchBlob(at('lessons', id, 'export'), postJson({ templateId, values: fill.values, copies: fill.copies }));
