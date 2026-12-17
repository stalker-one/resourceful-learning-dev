/**
 * MSW handlers for LessonStudio: an in-memory teacher so the pages work in tests and in the
 * mocked dev server. Reset between tests with `resetLessonStudioMocks()`.
 */

import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import { DEFAULT_SCHOOL_DAYS, addDays, isoDay, weekStart } from '../timetableGrid';
import { breakdownOf } from '../plannerLib';
import { sampleDocx, samplePdf } from './sampleDocx';
import type {
  BuiltInTemplate,
  ClassInput,
  ClassSuggestion,
  ClassView,
  LessonChunk,
  LessonPlan,
  LessonView,
  Occurrence,
  PlanSection,
  ShapedLesson,
  ProfileInput,
  SampleFill,
  DayLayout,
  SlotInput,
  SlotView,
  TeachingProfile,
  OutlineBlock,
  TemplateKind,
  TemplateList,
  TemplatePatch,
  TemplateSlot,
  TemplateView,
  TodaySummary,
  SchemeDetails,
  SchemePatch,
  SchemeView,
  SolTemplate,
  SchemeWeek,
  EvaluationInput,
  EvaluationRow,
} from '../types';

const HUB = 'National Curriculum (England)';

const defaultProfile = (): TeachingProfile => ({
  schoolName: '',
  country: 'United Kingdom',
  curriculumKind: 'hub',
  curriculumName: HUB,
  timezone: 'Europe/London',
  paperSize: 'A4',
  defaultDuration: 60,
  planningLayout: 'standard',
  defaultTemplateId: '',
  saved: false,
});

export const mockState = {
  profile: defaultProfile(),
  firstName: 'Samina',
  date: '2026-12-09',
  classes: [] as ClassView[],
  slots: [] as SlotView[],
  /** The teacher's school day (#1268), or null before they set one. */
  dayLayout: null as DayLayout | null,
  /** What "Describe your class" answers next. */
  suggestions: [] as ClassSuggestion[],
  lessons: [] as LessonView[],
  /** Lesson ids downloaded as Word files, in order. */
  downloads: [] as string[],
  /** The built-in layout each of those downloads asked for ('' for the default). */
  layouts: [] as string[],
  formats: [] as string[],
  templates: [] as TemplateView[],
  defaultId: '',
  slidesDefaultId: '',
  schoolDefaultId: '',
  schoolSlidesDefaultId: '',
  canManageSchool: false,
  /** What the next upload is read as. */
  uploadAs: { name: 'Hillside plan', kind: 'docx' as TemplateKind },
  /** What the next example plan upload is called (#1262). */
  exampleAs: 'Example plan.docx',
  /** Uploaded templates downloaded as they are (#1262), by id. */
  originals: [] as string[],
  /** Scheme of learning templates (#1267), what the next upload is called, and scheme downloads. */
  solTemplates: [] as SolTemplate[],
  solUploadAs: 'Science SOL.docx',
  schemeDownloads: [] as Array<{ schemeId: string; templateId: string }>,
  /** Files made from uploaded templates: samples (no lesson) and lesson downloads. */
  exports: [] as Array<{ lessonId: string; templateId: string; values: Array<{ id: string; text: string }> }>,
  /** What "Get a suggestion" answers next. */
  goals: ['Explain why equivalent fractions have the same value', 'Find equivalent fractions by scaling', 'Compare fractions using equivalence'],
  schemes: [] as SchemeView[],
  /** Each week regenerated, with what the teacher asked for. */
  regenerated: [] as Array<{ number: number; instruction: string }>,
  /** Set to make the next scheme generation fail. */
  failGenerate: false,
  nextId: 1,
};

export function resetLessonStudioMocks(): void {
  mockState.profile = defaultProfile();
  mockState.firstName = 'Samina';
  mockState.date = '2026-12-09';
  mockState.classes = [];
  mockState.slots = [];
  mockState.dayLayout = null;
  mockState.suggestions = [];
  mockState.lessons = [];
  mockState.downloads = [];
  mockState.layouts = [];
  mockState.formats = [];
  mockState.templates = [];
  mockState.defaultId = '';
  mockState.slidesDefaultId = '';
  mockState.schoolDefaultId = '';
  mockState.schoolSlidesDefaultId = '';
  mockState.canManageSchool = false;
  mockState.uploadAs = { name: 'Hillside plan', kind: 'docx' };
  mockState.exports = [];
  mockState.originals = [];
  mockState.solTemplates = [];
  mockState.solUploadAs = 'Science SOL.docx';
  mockState.schemeDownloads = [];
  mockState.exampleAs = 'Example plan.docx';
  mockState.schemes = [];
  mockState.regenerated = [];
  mockState.failGenerate = false;
  mockState.nextId = 1;
}

/** Slot occurrences from `from` to `to`, as the server expands them, with the lessons linked to them. */
export function occurrencesBetween(from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const slot of mockState.slots) {
      const schoolDays = mockState.dayLayout?.days ?? DEFAULT_SCHOOL_DAYS;
      const runs = slot.repeat === 'daily' ? schoolDays.includes(isoDay(date)) : slot.day === isoDay(date);
      if (!runs || (slot.from && date < slot.from) || (slot.until && date > slot.until)) continue;
      const lesson = mockState.lessons.find((item) => item.slotId === slot.id && item.date === date);
      out.push({
        key: `${slot.id}:${date}`,
        slotId: slot.id,
        date,
        day: isoDay(date),
        start: slot.start,
        end: slot.end,
        kind: slot.kind,
        title: slot.kind === 'lesson' ? slot.className || 'Lesson' : slot.title,
        classId: slot.classId,
        className: slot.className,
        subject: slot.subject,
        room: slot.room,
        period: slot.period,
        status: slot.kind === 'lesson' ? (lesson?.status ?? 'needs-planning') : null,
        lessonId: lesson?.id ?? null,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

export function todayFrom(): TodaySummary {
  const monday = weekStart(mockState.date);
  const week = occurrencesBetween(monday, addDays(monday, 6));
  const lessons = week.filter((item) => item.kind === 'lesson');
  const ready = lessons.filter((item) => item.status === 'ready' || item.status === 'taught');
  const today = lessons.filter((item) => item.date === mockState.date);
  return {
    date: mockState.date,
    teacher: { firstName: mockState.firstName },
    profile: mockState.profile,
    stats: {
      lessonsToday: today.length,
      readyToday: today.filter((item) => ready.includes(item)).length,
      needsPlanning: lessons.length - ready.length,
      lessonsThisWeek: lessons.length,
    },
    week: { ready: ready.length, total: lessons.length },
    timetable: week.filter((item) => item.date === mockState.date),
  };
}

/** A slot as the server answers it; tests seed `mockState.slots` with these. */
export function mockSlot(input: Partial<SlotInput> & Pick<SlotInput, 'day' | 'start' | 'end'>): SlotView {
  const owner = mockState.classes.find((item) => item.id === input.classId);
  return {
    kind: 'lesson',
    title: '',
    classId: '',
    subject: owner?.subject ?? '',
    room: '',
    period: '',
    from: '',
    until: '',
    ...input,
    repeat: input.repeat ?? 'weekly',
    id: `slot-${mockState.nextId++}`,
    className: owner?.name ?? '',
  };
}

const STAMP = '2026-12-09T09:00:00.000Z';

/** A SOL template as the server answers it (#1267): a week table with a column nothing fills. */
export function mockSolTemplate(name: string, overrides: Partial<SolTemplate> = {}): SolTemplate {
  const columns: SolTemplate['columns'] = [
    { index: 0, header: 'Week', field: 'week' },
    { index: 1, header: 'Unit / topic', field: 'unit' },
    { index: 2, header: 'Learning objective', field: 'objective' },
    { index: 3, header: 'Lessons', field: 'lessons' },
    { index: 4, header: 'Assessment', field: 'assessment' },
    { index: 5, header: 'Notes', field: null },
  ];
  return {
    id: `sol-${mockState.nextId++}`,
    name: name.replace(/\.docx$/i, ''),
    filename: name,
    size: 20480,
    columns,
    filled: columns.filter((column) => column.field).length,
    createdAt: STAMP,
    ...overrides,
  };
}

/** A class as the server would answer it; tests seed `mockState.classes` with these. */
export function mockClass(input: Partial<ClassInput> & { name: string; subject: string }, extra: Partial<ClassView> = {}): ClassView {
  return {
    yearGroup: '',
    keyStage: '',
    curriculumName: mockState.profile.curriculumName,
    pupilCount: input.pupils?.length ?? 0,
    duration: 60,
    attainment: '',
    needs: [],
    priorLearning: '',
    supportGroups: [],
    pupils: [],
    notes: '',
    ...input,
    id: `class-${mockState.nextId++}`,
    archived: false,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...extra,
  };
}

const sectionsFor = (duration: number): PlanSection[] => {
  const edge = Math.max(5, Math.round(duration / 6));
  return [
    { phase: 'starter', title: 'Starter', minutes: edge, teacherNotes: '', words: 0, breakdown: '' },
    { phase: 'main', title: 'Main activities', minutes: duration - 2 * edge, teacherNotes: '', words: 0, breakdown: '' },
    { phase: 'plenary', title: 'Plenary', minutes: edge, teacherNotes: '', words: 0, breakdown: '' },
  ];
};

/** A lesson as the server answers it; tests seed `mockState.lessons` with these. */
export function mockLesson(input: Partial<LessonView> & { classId: string }): LessonView {
  const owner = mockState.classes.find((item) => item.id === input.classId);
  const duration = input.duration ?? owner?.duration ?? 60;
  return {
    id: `lesson-${mockState.nextId++}`,
    className: owner?.name ?? '',
    slotId: '',
    date: '',
    status: 'draft',
    step: 1,
    title: input.topic || 'Untitled lesson',
    subject: owner?.subject ?? '',
    yearGroup: owner?.yearGroup ?? '',
    topic: '',
    duration,
    favourite: false,
    archived: false,
    outputFormat: 'docx',
    hasPlan: Boolean(input.plan),
    evaluated: Boolean(input.evaluation),
    updatedAt: '2026-12-09T09:00:00.000Z',
    createdAt: '2026-12-09T09:00:00.000Z',
    unit: '',
    hubUnitId: null,
    hubTopicId: null,
    goal: '',
    standards: '',
    sections: sectionsFor(duration),
    resources: [],
    differentiation: [],
    assessment: [],
    instructions: '',
    shape: null,
    plan: null,
    qa: [],
    generation: { state: 'idle', percent: 0, message: '', error: '' },
    evaluation: null,
    ...input,
  };
}

const CHUNK_MINUTES = { 'every-10': 10, 'every-5': 5, minute: 1, none: 0 } as const;

/** A long main part comes back as one line per time chunk (#1269), as the engine writes it. */
function mockChunks(section: PlanSection, from: number, topic: string): string {
  const every = CHUNK_MINUTES[breakdownOf(section)];
  if (!every || section.minutes <= every) return '';
  return Array.from({ length: Math.ceil(section.minutes / every) }, (_, i) => {
    const start = from + i * every;
    return `${start}–${Math.min(start + every, from + section.minutes)} min: the teacher models ${topic} and questions pupils, who then practise in pairs.`;
  }).join('\n');
}

/** The shape "Shape my lesson" answers: the teacher's parts, filled in. */
export function mockShape(lesson: LessonView): ShapedLesson {
  const starts = lesson.sections.map((_, index) => lesson.sections.slice(0, index).reduce((sum, part) => sum + part.minutes, 0));
  return {
    sections: lesson.sections.map((section, index) => ({
      phase: section.phase,
      title: section.title,
      minutes: section.minutes,
      activity: mockChunks(section, starts[index] ?? 0, lesson.topic) || section.teacherNotes || `${section.title} activity on ${lesson.topic}`,
      checkForUnderstanding: 'Mini whiteboards',
    })),
    keyVocabulary: ['numerator', 'denominator'],
    misconceptions: [],
    improvements: ['Leave time for pupils to explain their reasoning.'],
  };
}

/** The main part in two timed chunks (#1302), starting where the starter ends. */
function mockLessonChunks(lesson: LessonView, minutes: number): LessonChunk[] {
  const start = lesson.sections.find((section) => section.phase === 'starter')?.minutes ?? 0;
  const middle = start + Math.floor(minutes / 2);
  return [
    {
      start,
      end: middle,
      title: 'Model on the fraction wall',
      teacherDoes: 'Shades 1/2, then 2/4 on the same bar, thinking aloud.',
      pupilsDo: 'Copy the bars and find 3/6.',
      modelling: '1/2 = 2/4 = 3/6: the bar is cut into more parts, the shaded length stays the same.',
      questions: [{ question: 'Is 2/4 bigger than 1/2?', expectedAnswer: 'No, they are the same length.' }],
      checkForUnderstanding: 'Mini whiteboards: show a fraction equal to 1/2.',
      support: [{ who: 'EAL', how: "Sentence starter: '... is equal to ...'" }],
      extension: 'Find a fraction equal to 1/2 with a denominator of 100.',
      taGuidance: 'Sits with the EAL group for the first bar.',
      contingency: 'If pupils struggle, fold paper strips; if they finish early, the extension.',
    },
    {
      start: middle,
      end: start + minutes,
      title: 'Paired practice',
      teacherDoes: 'Circulates and asks pairs to explain one answer.',
      pupilsDo: 'Complete the equivalence table in pairs.',
    },
  ];
}

/** The lesson "Create my lesson" answers. */
export function mockPlan(lesson: LessonView): LessonPlan {
  return {
    overview: {
      title: lesson.topic || 'Lesson',
      summary: `Pupils work towards: ${lesson.goal}`,
      learningObjectives: [lesson.goal],
      successCriteria: ['I can explain my method'],
      keyVocabulary: ['numerator', 'denominator'],
      priorKnowledge: 'Halves and quarters',
    },
    sequence: lesson.sections.map((section) => ({
      phase: section.phase,
      title: section.title,
      minutes: section.minutes,
      teacherDoes: `Lead the ${section.title.toLowerCase()}`,
      pupilsDo: 'Work in pairs',
      checkForUnderstanding: 'Mini whiteboards',
      chunks: section.phase === 'main' ? mockLessonChunks(lesson, section.minutes) : [],
    })),
    teacherScript: lesson.sections.map((section) => ({ phase: section.phase, minutes: section.minutes, script: `Script for ${section.title}` })),
    pupilActivities: [{ title: 'Fraction wall', instructions: 'Shade equal parts', support: 'Use the wall', challenge: 'Find three more' }],
    resources: [{ name: 'Mini whiteboards', purpose: 'Quick checks' }],
    differentiation: { support: ['Fraction wall'], challenge: ['Simplify'], adaptations: [{ need: 'EAL', adaptation: 'Sentence starters' }] },
    assessment: {
      questions: [{ question: '1/2 = ?/4', answer: '2', kind: 'recall' }],
      misconceptions: [{ misconception: 'Adding the tops', correction: 'Multiply both parts' }],
      exitTicket: 'Write 3/4 another way',
    },
    standards: [{ code: '', text: 'Recognise and show equivalent fractions' }],
    recommendations: ['Print a fraction wall for each pair (not listed in your resources)'],
  };
}

const lessonNotFound = () => HttpResponse.json({ code: 'NOT_FOUND', message: 'That lesson was not found' }, { status: 404 });
// --- Templates (#1239) ---

export const BUILT_IN_TEMPLATES: BuiltInTemplate[] = [
  { id: 'builtin:quick-daily', layout: 'quick-daily', name: 'Quick Daily Plan', category: 'Lesson Plan', description: 'A simple, time-saving lesson plan for everyday use.', sections: ['Lesson details', 'Learning objectives', 'Success criteria', 'The lesson', 'Resources', 'Exit ticket'] },
  { id: 'builtin:detailed', layout: 'detailed', name: 'Detailed Teaching Plan', category: 'Teaching Plan', description: 'A comprehensive plan with objectives, activities and support.', sections: ['Lesson details', 'Learning objectives', 'Success criteria', 'Key vocabulary', 'Builds on', 'Curriculum standards', 'Lesson sequence', 'Teacher script', 'Pupil activities', 'Resources', 'Differentiation', 'Assessment'] },
  { id: 'builtin:guided-mentoring', layout: 'guided-mentoring', name: 'Guided Planning & Mentoring', category: 'Planning', description: 'Support for lesson planning, modelling and reflection.', sections: ['Lesson details', 'Learning objectives', 'Success criteria', 'Builds on', 'Curriculum standards', 'Lesson sequence', 'Teacher script', 'Pupil activities', 'Differentiation', 'Assessment', 'Planning and mentoring'] },
  { id: 'builtin:adaptive', layout: 'adaptive', name: 'Adaptive Teaching Plan', category: 'Adaptation', description: 'A flexible plan with differentiation and support strategies.', sections: ['Lesson details', 'Learning objectives', 'Success criteria', 'Builds on', 'Knowing the learners', 'Support', 'Challenge', 'Lesson sequence', 'Pupil activities', 'Resources', 'Assessment'] },
  { id: 'builtin:enquiry-discussion', layout: 'enquiry-discussion', name: 'Practical, Enquiry & Discussion', category: 'Discussion', description: 'Engaging, hands-on and discussion-based lesson structure.', sections: ['Lesson details', 'Enquiry question', 'Learning objectives', 'Key vocabulary', 'Lesson sequence', 'Pupil activities', 'Discussion prompts', 'Resources', 'Exit ticket'] },
  { id: 'builtin:lesson-sequence', layout: 'lesson-sequence', name: 'Lesson Sequence Plan', category: 'Sequence', description: 'Plan a sequence of lessons with clear progression.', sections: ['Lesson details', 'Learning objectives', 'Builds on', 'Curriculum standards', 'Learning episodes', 'Assessment', 'Across the sequence'] },
];

const templateSlot = (slot: Partial<TemplateSlot> & Pick<TemplateSlot, 'id' | 'original'>): TemplateSlot => ({
  location: 'Table 1',
  context: '',
  maxChars: 400,
  slide: 0,
  group: '',
  role: 'fixed',
  field: null,
  label: '',
  purpose: '',
  mode: 'replace',
  confidence: 0.9,
  needsConfirmation: false,
  ...slot,
});

/** A school's template as the AI reads it: a few parts to fill, one to check, the rest kept. */
export function mockTemplate(input: Partial<TemplateView> & { name: string; kind?: TemplateKind }, overrides: Partial<TemplateView> = {}): TemplateView {
  const slots = [
    templateSlot({ id: 't0r0c0', original: 'Teacher' }),
    templateSlot({ id: 't0r0c1', original: '', context: 'left: Teacher', role: 'field', field: 'teacher', label: 'Teacher' }),
    templateSlot({ id: 't0r1c1', original: 'Big Question: what do we want to find out?', role: 'field', field: 'big_question', label: 'Big Question', mode: 'inline', needsConfirmation: true, confidence: 0.6 }),
    templateSlot({ id: 't0r2c1', original: 'Standards', role: 'field', field: 'standards', label: 'Standards' }),
    templateSlot({ id: 'p4', location: 'Paragraph 5', original: 'Morning routine: reading circle' }),
  ];
  const view: TemplateView = {
    id: `template-${mockState.nextId++}`,
    kind: 'docx',
    filename: `${input.name}.${input.kind ?? 'docx'}`,
    status: 'draft',
    scope: 'mine',
    mine: true,
    fieldCount: 0,
    toCheck: 0,
    slideCount: input.kind === 'pptx' ? 3 : 0,
    hasExample: false,
    example: null,
    updatedAt: '2026-12-09T10:00:00.000Z',
    summary: 'A one-page lesson plan with a details table, a big question and the school’s routine.',
    sections: ['Lesson details', 'Big question', 'Routine'],
    repeatableSlides: [],
    slots,
    ...input,
    ...overrides,
  };
  if (view.example) view.hasExample = true;
  view.fieldCount = view.slots.filter((slot) => slot.role === 'field').length;
  view.toCheck = view.slots.filter((slot) => slot.role !== 'fixed' && slot.needsConfirmation).length;
  return view;
}

const templateNotFound = () => HttpResponse.json({ code: 'NOT_FOUND', message: 'That template was not found' }, { status: 404 });

function templateList(): TemplateList {
  const ready = (id: string) => BUILT_IN_TEMPLATES.some((item) => item.id === id) || mockState.templates.some((item) => item.id === id && item.status === 'ready');
  const deck = (id: string) => mockState.templates.some((item) => item.id === id && item.status === 'ready' && item.kind === 'pptx');
  const school = ready(mockState.schoolDefaultId) ? mockState.schoolDefaultId : '';
  const schoolSlides = deck(mockState.schoolSlidesDefaultId) ? mockState.schoolSlidesDefaultId : '';
  return {
    builtIn: BUILT_IN_TEMPLATES,
    templates: mockState.templates.map(({ slots: _slots, summary: _summary, sections: _sections, repeatableSlides: _repeatable, example: _example, ...summary }) => summary),
    defaultId: ready(mockState.defaultId) ? mockState.defaultId : school || 'builtin:detailed',
    slidesDefaultId: deck(mockState.slidesDefaultId) ? mockState.slidesDefaultId : schoolSlides,
    schoolDefaultId: school,
    schoolSlidesDefaultId: schoolSlides,
    canManageSchool: mockState.canManageSchool,
  };
}

function filledFor(template: TemplateView, title: string): Omit<SampleFill, 'lesson'> {
  const text: Record<string, string> = {
    teacher: mockState.firstName,
    big_question: `What makes ${title.toLowerCase()} work?`,
    standards: 'MA3.2 Use equivalent fractions',
  };
  return {
    values: template.slots
      .filter((slot) => slot.role === 'field')
      .map((slot) => ({ id: slot.id, text: text[slot.field ?? ''] ?? `${title}: ${slot.label}`, aiSuggested: slot.field === 'standards' })),
    copies: [],
    issues: ['Date is blank: the lesson has no date'],
  };
}


function saveLesson(lesson: LessonView): LessonView {
  const owner = mockState.classes.find((item) => item.id === lesson.classId);
  const stored = {
    ...lesson,
    className: owner?.name ?? lesson.className,
    title: lesson.plan?.overview.title || lesson.topic || 'Untitled lesson',
    hasPlan: Boolean(lesson.plan),
  };
  mockState.lessons = mockState.lessons.map((item) => (item.id === lesson.id ? stored : item));
  return stored;
}

const notFound = () => HttpResponse.json({ code: 'NOT_FOUND', message: 'That class was not found' }, { status: 404 });

/** The tidying the server does on save. */
const tidy = (input: ClassInput): ClassInput => ({
  ...input,
  needs: [...new Set(input.needs)],
  pupilCount: Math.max(input.pupilCount, input.pupils.length),
});

// Schemes of Learning (#1240)

/** What the AI plans for a week: the units in turn, two-part lessons, the last week an assessment. */
function plannedWeek(scheme: SchemeView, number: number): SchemeWeek {
  const unit = scheme.units[Math.min(scheme.units.length - 1, Math.floor(((number - 1) * scheme.units.length) / scheme.weekCount))];
  const topics = unit?.topics ?? [];
  const topic = topics.length ? topics[(number - 1) % topics.length].title : `${unit?.title ?? 'Unit'} ${number}`;
  return {
    number,
    unit: unit?.title ?? '',
    topic,
    objective: `Understand ${topic.toLowerCase()}`,
    lessons: Array.from({ length: scheme.lessonsPerWeek }, (_, index) => `${topic}: part ${index + 1}`),
    planned: Array.from({ length: scheme.lessonsPerWeek }, () => null),
    assessment: number === scheme.weekCount ? 'End of unit test' : 'Exit ticket',
    support: scheme.layout === 'inclusive' ? 'Sentence starters and a worked example' : '',
    standards: [{ code: 'KS3.N4', text: 'Use equivalent fractions', aiSuggested: true }],
    // The teacher's own headings (#1320): the AI writes under each one.
    cells: (scheme.columns ?? []).filter((column) => column.field === null).map((column) => ({ heading: column.heading, text: `${column.heading} for week ${number}` })),
  };
}

function withCounts(scheme: SchemeView): SchemeView {
  const weeks = scheme.weeks.map((week) => ({
    ...week,
    planned: week.planned.map((link) => (link && mockState.lessons.some((lesson) => lesson.id === link.id) ? link : null)),
  }));
  return {
    ...scheme,
    weeks,
    generated: weeks.length > 0,
    plannedLessons: weeks.reduce((sum, week) => sum + week.planned.filter(Boolean).length, 0),
    totalLessons: weeks.reduce((sum, week) => sum + week.lessons.length, 0),
  };
}

export function mockScheme(input: Partial<SchemeView> & { classId: string }): SchemeView {
  const owner = mockState.classes.find((item) => item.id === input.classId);
  const scheme: SchemeView = {
    id: `scheme-${mockState.nextId++}`,
    title: 'Number: fractions',
    layout: 'term-overview',
    className: owner?.name ?? '',
    subject: owner?.subject ?? '',
    yearGroup: owner?.yearGroup ?? '',
    weekCount: 3,
    lessonsPerWeek: 2,
    status: 'draft',
    archived: false,
    generated: false,
    plannedLessons: 0,
    totalLessons: 0,
    updatedAt: '2026-12-09T09:00:00.000Z',
    units: [{ title: 'Fractions', hubUnitId: null, topics: [] }],
    startDate: '',
    notes: '',
    standards: '',
    overview: '',
    columns: [],
    solTemplateId: '',
    weeks: [],
    ...input,
  };
  return withCounts(scheme);
}

export function generatedWeeks(scheme: SchemeView): SchemeWeek[] {
  return Array.from({ length: scheme.weekCount }, (_, index) => plannedWeek(scheme, index + 1));
}

const schemeNotFound = () => HttpResponse.json({ code: 'NOT_FOUND', message: 'That scheme was not found' }, { status: 404 });

function updateScheme(id: string, change: (scheme: SchemeView) => SchemeView): SchemeView | null {
  const index = mockState.schemes.findIndex((row) => row.id === id);
  if (index < 0) return null;
  mockState.schemes[index] = withCounts(change(mockState.schemes[index]));
  return mockState.schemes[index];
}

// Lesson Evaluations (#1241)

const evaluationRow = (lesson: LessonView): EvaluationRow => {
  const { hubTopicId: _h, goal: _g, standards: _s, sections: _se, resources: _r, differentiation: _d, assessment: _a, instructions: _i, shape: _sh, plan: _p, qa: _q, generation: _ge, ...summary } = lesson;
  return { ...summary, evaluated: Boolean(lesson.evaluation), evaluation: lesson.evaluation };
};

const evaluationHandlers = [
  http.get(api('/api/lesson-studio/evaluations'), () => {
    const rows = mockState.lessons.filter((lesson) => !lesson.archived && (lesson.status === 'taught' || lesson.evaluation)).map(evaluationRow);
    const when = (row: EvaluationRow) => row.date || row.updatedAt.slice(0, 10);
    return HttpResponse.json({
      awaiting: rows.filter((row) => !row.evaluation).sort((a, b) => when(b).localeCompare(when(a))),
      previous: rows.filter((row) => row.evaluation).sort((a, b) => (b.evaluation?.recordedAt ?? '').localeCompare(a.evaluation?.recordedAt ?? '')),
    });
  }),
  http.put(api('/api/lesson-studio/lessons/:id/evaluation'), async ({ params, request }) => {
    const index = mockState.lessons.findIndex((lesson) => lesson.id === params.id);
    if (index < 0) return HttpResponse.json({ code: 'NOT_FOUND', message: 'That lesson was not found' }, { status: 404 });
    const body = (await request.json()) as EvaluationInput;
    const lesson = { ...mockState.lessons[index], status: 'taught' as const, evaluation: { ...body, recordedAt: `2026-12-09T10:00:0${mockState.nextId++ % 10}.000Z` } };
    mockState.lessons[index] = { ...lesson, evaluated: true };
    return HttpResponse.json(evaluationRow(mockState.lessons[index]));
  }),
];

const schemeHandlers = [
  http.get(api('/api/lesson-studio/schemes'), ({ request }) => {
    const view = new URL(request.url).searchParams.get('view') ?? 'active';
    const rows = mockState.schemes.map(withCounts).filter((item) => view === 'all' || item.archived === (view === 'archived'));
    return HttpResponse.json({ schemes: rows.map(({ units: _u, weeks: _w, startDate: _s, notes: _n, standards: _st, overview: _o, ...summary }) => summary) });
  }),
  http.post(api('/api/lesson-studio/schemes'), async ({ request }) => {
    const body = (await request.json()) as SchemeDetails & { classId: string };
    const scheme = mockScheme(body);
    mockState.schemes.unshift(scheme);
    return HttpResponse.json(scheme, { status: 201 });
  }),
  http.get(api('/api/lesson-studio/schemes/:id'), ({ params }) => {
    const scheme = mockState.schemes.find((row) => row.id === params.id);
    return scheme ? HttpResponse.json(withCounts(scheme)) : schemeNotFound();
  }),
  http.patch(api('/api/lesson-studio/schemes/:id'), async ({ params, request }) => {
    const { week, ...rest } = (await request.json()) as SchemePatch;
    const scheme = updateScheme(String(params.id), (current) => ({
      ...current,
      ...rest,
      weeks: week ? current.weeks.map((row) => (row.number === week.number ? { ...row, ...week, planned: (week.lessons ?? row.lessons).map((_, i) => row.planned[i] ?? null) } : row)) : current.weeks,
    }));
    return scheme ? HttpResponse.json(scheme) : schemeNotFound();
  }),
  http.delete(api('/api/lesson-studio/schemes/:id'), ({ params }) => {
    const before = mockState.schemes.length;
    mockState.schemes = mockState.schemes.filter((row) => row.id !== params.id);
    return before === mockState.schemes.length ? schemeNotFound() : new HttpResponse(null, { status: 204 });
  }),
  http.post(api('/api/lesson-studio/schemes/:id/generate'), ({ params }) => {
    if (mockState.failGenerate) {
      mockState.failGenerate = false;
      return HttpResponse.json({ code: 'ENGINE_UNAVAILABLE', message: 'The AI is busy. Try again in a moment.' }, { status: 503 });
    }
    const scheme = updateScheme(String(params.id), (current) => ({ ...current, overview: `${current.title}, week by week.`, weeks: generatedWeeks(current), status: 'draft' }));
    return scheme ? HttpResponse.json(scheme) : schemeNotFound();
  }),
  http.post(api('/api/lesson-studio/schemes/:id/weeks/:number/regenerate'), async ({ params, request }) => {
    const number = Number(params.number);
    const { instruction = '' } = (await request.json()) as { instruction?: string };
    mockState.regenerated.push({ number, instruction });
    const scheme = updateScheme(String(params.id), (current) => ({
      ...current,
      weeks: current.weeks.map((row) => (row.number === number ? { ...row, topic: `${row.topic} (rewritten)`, lessons: row.lessons.map((_, i) => `Practical ${i + 1}`) } : row)),
    }));
    return scheme ? HttpResponse.json(scheme) : schemeNotFound();
  }),
  http.post(api('/api/lesson-studio/schemes/:id/weeks/:number/lessons'), async ({ params, request }) => {
    const number = Number(params.number);
    const { index } = (await request.json()) as { index: number };
    const scheme = mockState.schemes.find((row) => row.id === params.id);
    const week = scheme?.weeks.find((row) => row.number === number);
    if (!scheme || !week || !week.lessons[index]) return schemeNotFound();
    const lesson = mockLesson({ classId: scheme.classId, topic: week.lessons[index], goal: week.objective, standards: scheme.standards });
    mockState.lessons.push(lesson);
    const updated = updateScheme(scheme.id, (current) => ({
      ...current,
      weeks: current.weeks.map((row) => (row.number === number ? { ...row, planned: row.planned.map((link, i) => (i === index ? { id: lesson.id, status: 'draft' as const } : link)) } : row)),
    }));
    return HttpResponse.json({ lesson, scheme: updated }, { status: 201 });
  }),
];

export const lessonStudioHandlers = [
  ...schemeHandlers,
  ...evaluationHandlers,
  http.get(api('/api/lesson-studio/today'), () => HttpResponse.json(todayFrom())),
  http.get(api('/api/lesson-studio/profile'), () => HttpResponse.json(mockState.profile)),
  http.put(api('/api/lesson-studio/profile'), async ({ request }) => {
    const body = (await request.json()) as ProfileInput;
    mockState.profile = {
      ...body,
      curriculumName: body.curriculumKind === 'hub' ? HUB : body.curriculumName,
      saved: true,
    };
    return HttpResponse.json(mockState.profile);
  }),

  http.get(api('/api/lesson-studio/classes'), ({ request }) => {
    const view = new URL(request.url).searchParams.get('view') ?? 'active';
    const rows = mockState.classes.filter((item) => view === 'all' || item.archived === (view === 'archived'));
    return HttpResponse.json({ classes: rows });
  }),
  http.post(api('/api/lesson-studio/classes/organise'), () => HttpResponse.json({ suggestions: mockState.suggestions })),
  http.post(api('/api/lesson-studio/classes'), async ({ request }) => {
    const item = mockClass(tidy((await request.json()) as ClassInput));
    mockState.classes.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  http.get(api('/api/lesson-studio/classes/:id'), ({ params }) => {
    const item = mockState.classes.find((row) => row.id === params.id);
    return item ? HttpResponse.json(item) : notFound();
  }),
  http.put(api('/api/lesson-studio/classes/:id'), async ({ params, request }) => {
    const index = mockState.classes.findIndex((row) => row.id === params.id);
    if (index < 0) return notFound();
    const item = { ...mockState.classes[index], ...tidy((await request.json()) as ClassInput) };
    mockState.classes[index] = item;
    return HttpResponse.json(item);
  }),
  http.patch(api('/api/lesson-studio/classes/:id'), async ({ params, request }) => {
    const item = mockState.classes.find((row) => row.id === params.id);
    if (!item) return notFound();
    item.archived = ((await request.json()) as { archived: boolean }).archived;
    return HttpResponse.json(item);
  }),
  http.delete(api('/api/lesson-studio/classes/:id'), ({ params }) => {
    const before = mockState.classes.length;
    mockState.classes = mockState.classes.filter((row) => row.id !== params.id);
    mockState.slots = mockState.slots.filter((slot) => slot.classId !== params.id);
    mockState.lessons = mockState.lessons.filter((lesson) => lesson.classId !== params.id);
    return before === mockState.classes.length ? notFound() : new HttpResponse(null, { status: 204 });
  }),

  http.get(api('/api/lesson-studio/slots'), () => HttpResponse.json({ slots: mockState.slots })),
  http.post(api('/api/lesson-studio/slots'), async ({ request }) => {
    const slot = mockSlot((await request.json()) as SlotInput);
    mockState.slots.push(slot);
    return HttpResponse.json(slot, { status: 201 });
  }),
  http.put(api('/api/lesson-studio/slots/:id'), async ({ params, request }) => {
    const index = mockState.slots.findIndex((slot) => slot.id === params.id);
    if (index < 0) return HttpResponse.json({ code: 'NOT_FOUND', message: 'That timetable slot was not found' }, { status: 404 });
    const slot = { ...mockSlot((await request.json()) as SlotInput), id: String(params.id) };
    mockState.slots[index] = slot;
    return HttpResponse.json(slot);
  }),
  http.delete(api('/api/lesson-studio/slots/:id'), ({ params }) => {
    mockState.slots = mockState.slots.filter((slot) => slot.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(api('/api/lesson-studio/day-layout'), () => HttpResponse.json({ layout: mockState.dayLayout })),
  http.put(api('/api/lesson-studio/day-layout'), async ({ request }) => {
    const layout = (await request.json()) as DayLayout;
    mockState.dayLayout = {
      ...layout,
      days: [...new Set(layout.days)].sort((a, b) => a - b),
      perDay: layout.pattern === 'varies' ? layout.perDay.filter((item) => layout.days.includes(item.day)) : [],
      breaks: [...layout.breaks].sort((a, b) => a.start.localeCompare(b.start)),
    };
    return HttpResponse.json({ layout: mockState.dayLayout });
  }),
  http.get(api('/api/lesson-studio/timetable'), ({ request }) => {
    const query = new URL(request.url).searchParams;
    const from = query.get('from') ?? mockState.date;
    const to = query.get('to') ?? from;
    return HttpResponse.json({ from, to, occurrences: occurrencesBetween(from, to) });
  }),

  http.get(api('/api/lesson-studio/lessons'), ({ request }) => {
    const query = new URL(request.url).searchParams;
    const view = query.get('view') ?? 'active';
    const rows = mockState.lessons.filter(
      (item) =>
        (view === 'all' || item.archived === (view === 'archived')) &&
        (!query.get('classId') || item.classId === query.get('classId')) &&
        (!query.get('status') || item.status === query.get('status')),
    );
    return HttpResponse.json({ lessons: rows });
  }),
  http.post(api('/api/lesson-studio/lessons'), async ({ request }) => {
    const body = (await request.json()) as { classId: string; slotId?: string; date?: string; topic?: string };
    if (!mockState.classes.some((item) => item.id === body.classId)) {
      return HttpResponse.json({ code: 'VALIDATION_ERROR', message: 'Choose one of your classes' }, { status: 400 });
    }
    const lesson = mockLesson({ classId: body.classId, slotId: body.slotId ?? '', date: body.date ?? '', topic: body.topic ?? '' });
    mockState.lessons.push(lesson);
    return HttpResponse.json(lesson, { status: 201 });
  }),
  http.get(api('/api/lesson-studio/lessons/:id'), ({ params }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    return lesson ? HttpResponse.json(lesson) : lessonNotFound();
  }),
  http.patch(api('/api/lesson-studio/lessons/:id'), async ({ params, request }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson) return lessonNotFound();
    return HttpResponse.json(saveLesson({ ...lesson, ...((await request.json()) as Partial<LessonView>) }));
  }),
  http.delete(api('/api/lesson-studio/lessons/:id'), ({ params }) => {
    const before = mockState.lessons.length;
    mockState.lessons = mockState.lessons.filter((item) => item.id !== params.id);
    return before === mockState.lessons.length ? lessonNotFound() : new HttpResponse(null, { status: 204 });
  }),
  http.post(api('/api/lesson-studio/lessons/:id/goals'), () => HttpResponse.json({ goals: mockState.goals, standards: [{ code: 'Y5', text: 'Recognise equivalent fractions' }] })),
  http.post(api('/api/lesson-studio/lessons/:id/shape'), ({ params }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson) return lessonNotFound();
    return HttpResponse.json(saveLesson({ ...lesson, shape: mockShape(lesson), step: Math.max(lesson.step, 2) }));
  }),
  // The mock finishes at once: the page sees the lesson ready on its first answer.
  http.post(api('/api/lesson-studio/lessons/:id/generate'), ({ params }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson) return lessonNotFound();
    const qa = [{ section: 'assessment', severity: 'minor' as const, problem: 'One answer was incomplete', correction: 'Completed the answer' }];
    return HttpResponse.json(saveLesson({ ...lesson, plan: mockPlan(lesson), qa, step: 3 }), { status: 202 });
  }),
  http.post(api('/api/lesson-studio/lessons/:id/regenerate'), async ({ params, request }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson?.plan) return lessonNotFound();
    const { section } = (await request.json()) as { section: string };
    const plan = section === 'assessment' ? { ...lesson.plan, assessment: { ...lesson.plan.assessment, exitTicket: 'A harder exit ticket' } } : lesson.plan;
    return HttpResponse.json(saveLesson({ ...lesson, plan }));
  }),
  // My Lessons (#1238)
  http.post(api('/api/lesson-studio/lessons/:id/duplicate'), ({ params }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson) return lessonNotFound();
    const copy: LessonView = {
      ...lesson,
      id: `lesson-${mockState.nextId++}`,
      title: `${lesson.title} (copy)`,
      status: 'draft',
      favourite: false,
      archived: false,
      slotId: '',
      date: '',
    };
    mockState.lessons.push(copy);
    return HttpResponse.json(copy, { status: 201 });
  }),
  http.post(api('/api/lesson-studio/lessons/:id/adapt'), async ({ params, request }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson?.plan) return lessonNotFound();
    const { classId } = (await request.json()) as { classId: string };
    const target = mockState.classes.find((item) => item.id === classId);
    if (!target || classId === lesson.classId) return HttpResponse.json({ code: 'VALIDATION_ERROR', message: 'Choose a different class' }, { status: 400 });
    const plan = { ...lesson.plan, overview: { ...lesson.plan.overview, title: `${lesson.plan.overview.title} for ${target.name}` } };
    const adapted = mockLesson({ classId, topic: lesson.topic, goal: lesson.goal, plan, step: 3 });
    adapted.title = plan.overview.title;
    mockState.lessons.push(adapted);
    return HttpResponse.json(adapted, { status: 201 });
  }),
  http.get(api('/api/lesson-studio/lessons/:id/download'), async ({ params, request }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson?.plan) return lessonNotFound();
    mockState.downloads.push(lesson.id);
    const layout = new URL(request.url).searchParams.get('layout') ?? '';
    mockState.layouts.push(layout);
    const format = new URL(request.url).searchParams.get('format') ?? 'docx';
    mockState.formats.push(format);
    if (format === 'pdf') return new HttpResponse(samplePdf(lesson.plan.overview.title), { headers: { 'Content-Type': 'application/pdf' } });
    if (format === 'pptx') {
      return new HttpResponse('PK fake pptx', { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation' } });
    }
    const { plan } = lesson;
    const file = await sampleDocx(
      plan.overview.title,
      `${layout || 'detailed'} layout · ${lesson.className} · ${lesson.duration} minutes`,
      [
        { heading: 'Summary', lines: [plan.overview.summary] },
        { heading: 'Learning objectives', lines: plan.overview.learningObjectives },
        ...plan.sequence.map((step) => ({ heading: `${step.title} (${step.minutes} min)`, lines: [`Teacher: ${step.teacherDoes}`, `Pupils: ${step.pupilsDo}`] })),
      ],
      [
        ['Class', lesson.className],
        ['Subject', lesson.subject],
        ['Topic', lesson.topic],
      ],
    );
    return new HttpResponse(file, {
      headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    });
  }),
  // Template view (#1285): the lesson in a built-in layout.
  http.get(api('/api/lesson-studio/lessons/:id/preview'), ({ params, request }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson?.plan) return lessonNotFound();
    const layout = new URL(request.url).searchParams.get('layout') ?? 'detailed';
    const blocks: OutlineBlock[] = [
      { kind: 'heading', text: lesson.plan.overview.title, level: 0, rows: [] },
      { kind: 'heading', text: 'Summary', level: 1, rows: [] },
      { kind: 'paragraph', text: lesson.plan.overview.summary || 'The lesson summary.', level: 0, rows: [] },
    ];
    return HttpResponse.json({ layout, blocks, truncated: false });
  }),
  // Templates (#1239)
  http.get(api('/api/lesson-studio/templates'), () => HttpResponse.json(templateList())),
  // MSW in jsdom cannot read a File out of a multipart body: the upload is read as `uploadAs`.
  http.post(api('/api/lesson-studio/templates'), () => {
    const made = mockTemplate(mockState.uploadAs);
    mockState.templates.unshift(made);
    return HttpResponse.json(made, { status: 201 });
  }),
  http.put(api('/api/lesson-studio/templates/default'), async ({ request }) => {
    const { templateId, scope } = (await request.json()) as { templateId: string; scope?: 'me' | 'school' };
    const found = mockState.templates.find((item) => item.id === templateId);
    if (found && found.status !== 'ready') return HttpResponse.json({ code: 'TEMPLATE_NOT_READY', message: 'Check and save the template first' }, { status: 400 });
    const slides = templateId === 'builtin:slides' || found?.kind === 'pptx';
    const id = templateId === 'builtin:slides' ? '' : templateId;
    if (scope === 'school') mockState[slides ? 'schoolSlidesDefaultId' : 'schoolDefaultId'] = id;
    else mockState[slides ? 'slidesDefaultId' : 'defaultId'] = id;
    const { defaultId, slidesDefaultId, schoolDefaultId, schoolSlidesDefaultId } = templateList();
    return HttpResponse.json({ defaultId, slidesDefaultId, schoolDefaultId, schoolSlidesDefaultId });
  }),
  http.get(api('/api/lesson-studio/templates/:id'), ({ params }) => {
    const found = mockState.templates.find((item) => item.id === params.id);
    return found ? HttpResponse.json(found) : templateNotFound();
  }),
  http.patch(api('/api/lesson-studio/templates/:id'), async ({ params, request }) => {
    const found = mockState.templates.find((item) => item.id === params.id);
    if (!found) return templateNotFound();
    const patch = (await request.json()) as TemplatePatch;
    let slots = found.slots;
    for (const edit of patch.slots ?? []) {
      slots = slots.map((slot) =>
        slot.id === edit.id
          ? { ...slot, role: edit.role, field: edit.role === 'field' ? (edit.field ?? slot.field ?? 'other') : slot.field, label: edit.label ?? slot.label, mode: edit.mode ?? slot.mode, needsConfirmation: false }
          : slot,
      );
    }
    const next: TemplateView = {
      ...found,
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.scope ? { scope: patch.scope } : {}),
      ...(patch.status ? { status: patch.status } : {}),
      slots,
    };
    next.fieldCount = slots.filter((slot) => slot.role === 'field').length;
    next.toCheck = slots.filter((slot) => slot.role !== 'fixed' && slot.needsConfirmation).length;
    mockState.templates = mockState.templates.map((item) => (item.id === found.id ? next : item));
    return HttpResponse.json(next);
  }),
  http.delete(api('/api/lesson-studio/templates/:id'), ({ params }) => {
    mockState.templates = mockState.templates.filter((item) => item.id !== params.id);
    if (mockState.defaultId === params.id) mockState.defaultId = '';
    if (mockState.slidesDefaultId === params.id) mockState.slidesDefaultId = '';
    return new HttpResponse(null, { status: 204 });
  }),
  // Previews and example plans (#1262)
  http.get(api('/api/lesson-studio/templates/builtin/:layout/preview'), ({ params }) => {
    const template = BUILT_IN_TEMPLATES.find((item) => item.layout === params.layout);
    if (!template) return templateNotFound();
    const blocks: OutlineBlock[] = [
      { kind: 'heading', text: 'Equivalent fractions', level: 0, rows: [] },
      { kind: 'table', text: '', level: 0, rows: [['Class', '9X Maths'], ['Subject', 'Mathematics']] },
      ...template.sections.slice(1).flatMap((section): OutlineBlock[] => [
        { kind: 'heading', text: section, level: 1, rows: [] },
        { kind: 'bullet', text: `What the sample lesson puts under ${section.toLowerCase()}`, level: 0, rows: [] },
      ]),
    ];
    return HttpResponse.json({ blocks, truncated: false });
  }),
  http.get(api('/api/lesson-studio/templates/:id/preview'), ({ params }) => {
    const found = mockState.templates.find((item) => item.id === params.id);
    if (!found) return templateNotFound();
    const blocks: OutlineBlock[] = [
      { kind: 'paragraph', text: `${found.name}`, level: 0, rows: [] },
      { kind: 'table', text: '', level: 0, rows: [['Teacher', ''], ['Big Question', 'Big Question: what do we want to find out?'], ['Standards', 'Standards']] },
      { kind: 'paragraph', text: 'Morning routine: reading circle', level: 0, rows: [] },
    ];
    return HttpResponse.json({ blocks, truncated: false });
  }),
  http.get(api('/api/lesson-studio/sol-templates'), () => HttpResponse.json({ templates: mockState.solTemplates })),
  http.post(api('/api/lesson-studio/sol-templates'), () => {
    const name = mockState.solUploadAs;
    if (!name.toLowerCase().endsWith('.docx')) {
      return HttpResponse.json({ code: 'TEMPLATE_FILE_TYPE', message: 'A scheme of learning template must be a Word (.docx) file' }, { status: 400 });
    }
    if (/no table/i.test(name)) {
      return HttpResponse.json(
        { code: 'LESSON_STUDIO_TEMPLATE_UNREADABLE', message: 'We could not find a week-by-week table. Use a Word file with a table whose top row names its columns, for example Week, Unit, Objective, Lessons, Assessment.' },
        { status: 422 },
      );
    }
    const made = mockSolTemplate(name);
    mockState.solTemplates.unshift(made);
    return HttpResponse.json(made, { status: 201 });
  }),
  http.get(api('/api/lesson-studio/sol-templates/:id/preview'), ({ params }) => {
    if (!mockState.solTemplates.some((item) => item.id === params.id)) return templateNotFound();
    const blocks: OutlineBlock[] = [
      { kind: 'heading', text: 'Year 9 Science: Scheme of Learning', level: 1, rows: [] },
      { kind: 'table', text: '', level: 0, rows: [['Week', 'Unit / topic', 'Learning objective', 'Lessons', 'Assessment', 'Notes'], ['', '', '', '', '', '']] },
    ];
    return HttpResponse.json({ blocks, truncated: false });
  }),
  http.get(api('/api/lesson-studio/sol-templates/:id/file'), ({ params }) => {
    if (!mockState.solTemplates.some((item) => item.id === params.id)) return templateNotFound();
    mockState.originals.push(String(params.id));
    return new HttpResponse('PK original', { headers: { 'Content-Type': 'application/octet-stream' } });
  }),
  http.delete(api('/api/lesson-studio/sol-templates/:id'), ({ params }) => {
    const before = mockState.solTemplates.length;
    mockState.solTemplates = mockState.solTemplates.filter((item) => item.id !== params.id);
    return before === mockState.solTemplates.length ? templateNotFound() : new HttpResponse(null, { status: 204 });
  }),
  http.post(api('/api/lesson-studio/schemes/:id/download'), async ({ params, request }) => {
    const found = mockState.schemes.find((item) => item.id === params.id);
    if (!found) return schemeNotFound();
    if (!found.weeks.length) return HttpResponse.json({ code: 'SCHEME_NOT_PLANNED', message: 'Plan the weeks before downloading the scheme' }, { status: 400 });
    const { templateId = '' } = (await request.json()) as { templateId?: string };
    if (templateId && !mockState.solTemplates.some((item) => item.id === templateId)) return templateNotFound();
    mockState.schemeDownloads.push({ schemeId: String(params.id), templateId });
    return new HttpResponse('PK scheme', { headers: { 'Content-Type': 'application/octet-stream' } });
  }),
  http.get(api('/api/lesson-studio/templates/:id/file'), ({ params }) => {
    if (!mockState.templates.some((item) => item.id === params.id)) return templateNotFound();
    mockState.originals.push(String(params.id));
    return new HttpResponse('PK original', { headers: { 'Content-Type': 'application/octet-stream' } });
  }),
  http.post(api('/api/lesson-studio/templates/:id/example'), ({ params }) => {
    const found = mockState.templates.find((item) => item.id === params.id);
    if (!found) return templateNotFound();
    const filename = mockState.exampleAs;
    const text = '## Starter\nPairs read the model poem aloud and underline the imagery.\n\n## I do\nModel the first stanza, thinking aloud about each word choice.';
    const next: TemplateView = {
      ...found,
      hasExample: true,
      example: { filename, kind: filename.toLowerCase().endsWith('.pptx') ? 'pptx' : 'docx', size: 2048, chars: text.length, truncated: false, uploadedAt: '2026-12-09T10:00:00.000Z', excerpt: text },
    };
    mockState.templates = mockState.templates.map((item) => (item.id === found.id ? next : item));
    return HttpResponse.json(next);
  }),
  http.delete(api('/api/lesson-studio/templates/:id/example'), ({ params }) => {
    const found = mockState.templates.find((item) => item.id === params.id);
    if (!found) return templateNotFound();
    const next: TemplateView = { ...found, hasExample: false, example: null };
    mockState.templates = mockState.templates.map((item) => (item.id === found.id ? next : item));
    return HttpResponse.json(next);
  }),
  http.post(api('/api/lesson-studio/templates/:id/sample'), async ({ params, request }) => {
    const found = mockState.templates.find((item) => item.id === params.id);
    if (!found) return templateNotFound();
    const { lessonId } = (await request.json()) as { lessonId?: string };
    const lesson = lessonId ? mockState.lessons.find((item) => item.id === lessonId) : [...mockState.lessons].reverse().find((item) => item.plan);
    return HttpResponse.json({ lesson: lesson ? { id: lesson.id, title: lesson.title } : null, ...filledFor(found, lesson?.title ?? 'Impressionism: capturing light and colour') });
  }),
  http.post(api('/api/lesson-studio/templates/:id/sample-file'), ({ params }) => {
    mockState.exports.push({ lessonId: '', templateId: String(params.id), values: [] });
    return new HttpResponse('PK sample', { headers: { 'Content-Type': 'application/octet-stream' } });
  }),
  http.post(api('/api/lesson-studio/lessons/:id/fill'), async ({ params, request }) => {
    const lesson = mockState.lessons.find((item) => item.id === params.id);
    if (!lesson?.plan) return lessonNotFound();
    const { templateId } = (await request.json()) as { templateId: string };
    const found = mockState.templates.find((item) => item.id === templateId);
    if (!found) return templateNotFound();
    const filled = filledFor(found, lesson.title);
    const slots = new Map(found.slots.map((slot) => [slot.id, slot]));
    const { slots: _slots, summary: _summary, sections: _sections, repeatableSlides: _repeatable, ...summary } = found;
    return HttpResponse.json({
      template: summary,
      values: filled.values.map((value) => {
        const slot = slots.get(value.id);
        return { ...value, label: slot?.label ?? value.id, field: slot?.field ?? null, slide: slot?.slide ?? 0, maxChars: slot?.maxChars ?? 400, copy: false };
      }),
      copies: filled.copies,
      issues: filled.issues,
    });
  }),
  http.post(api('/api/lesson-studio/lessons/:id/export'), async ({ params, request }) => {
    const body = (await request.json()) as { templateId: string; values: Array<{ id: string; text: string }> };
    mockState.exports.push({ lessonId: String(params.id), templateId: body.templateId, values: body.values });
    const template = mockState.templates.find((item) => item.id === body.templateId);
    const file = await sampleDocx(template?.name ?? 'School template', 'Filled with the lesson', [{ heading: 'Parts of the template', lines: body.values.map((value) => value.text || '—') }], [['Template', template?.name ?? '']]);
    return new HttpResponse(file, { headers: { 'Content-Type': 'application/octet-stream' } });
  }),
];
