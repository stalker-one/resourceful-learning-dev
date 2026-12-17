/** LessonStudio shapes, as `/api/lesson-studio` answers them (server `modules/lesson-studio`). */

export type CurriculumKind = 'hub' | 'other';
export type PaperSize = 'A4' | 'Letter';
export type PlanningLayout = 'standard' | 'detailed' | 'quick';

export type TeachingProfile = {
  schoolName: string;
  country: string;
  curriculumKind: CurriculumKind;
  curriculumName: string;
  timezone: string;
  paperSize: PaperSize;
  defaultDuration: number;
  planningLayout: PlanningLayout;
  defaultTemplateId: string;
  saved: boolean;
};

export type ProfileInput = Omit<TeachingProfile, 'saved'>;

export type TodayStats = {
  lessonsToday: number;
  readyToday: number;
  needsPlanning: number;
  lessonsThisWeek: number;
};

export type TodaySummary = {
  date: string;
  teacher: { firstName: string };
  profile: TeachingProfile;
  stats: TodayStats;
  week: { ready: number; total: number };
  timetable: Occurrence[];
};

export type Attainment = 'working-towards' | 'mixed' | 'expected' | 'greater-depth';

export type SupportGroup = { name: string; strategy: string };

/** A pupil is a code or initials, never a name. */
export type Pupil = { code: string; groups: string[]; note: string };

export type ClassInput = {
  name: string;
  subject: string;
  yearGroup: string;
  keyStage: '' | 'KS1' | 'KS2' | 'KS3' | 'KS4' | 'KS5';
  curriculumName: string;
  pupilCount: number;
  duration: number;
  attainment: Attainment | '';
  needs: string[];
  priorLearning: string;
  supportGroups: SupportGroup[];
  pupils: Pupil[];
  notes: string;
};

export type ClassView = ClassInput & {
  id: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SuggestionField = 'attainment' | 'need' | 'prior-learning' | 'support-group' | 'pupil';

/** One thing "Describe your class" found in the teacher's notes; `quote` is their own words. */
export type ClassSuggestion = {
  field: SuggestionField;
  value: string;
  detail: string;
  pupilCodes: string[];
  quote: string;
};

export type SlotKind = 'lesson' | 'planning' | 'lunch' | 'meeting' | 'other';

export type LessonStatus = 'needs-planning' | 'draft' | 'ready' | 'taught';

/** 'weekly' runs on `day`; 'daily' runs on every school day of the layout (#1268). */
export type SlotRepeat = 'weekly' | 'daily';

export type BreakKind = 'break' | 'lunch';

/**
 * The teacher's school day (#1268). Lessons follow each other from `start`; a break or lunch sits
 * at its own time, before the first lesson that would run into it. `perDay` gives a day its own
 * number of lessons when `pattern` is 'varies'.
 */
export type DayLayout = {
  start: string;
  end: string;
  days: number[];
  lessons: number;
  lessonMinutes: number;
  pattern: 'same' | 'varies';
  perDay: Array<{ day: number; lessons: number }>;
  breaks: Array<{ kind: BreakKind; start: string; minutes: number }>;
};

/** A recurring block on the timetable. `day` is ISO: 1 is Monday, 7 is Sunday. */
export type SlotInput = {
  kind: SlotKind;
  title: string;
  classId: string;
  subject: string;
  room: string;
  period: string;
  day: number;
  repeat: SlotRepeat;
  start: string;
  end: string;
  from: string;
  until: string;
};

export type SlotView = SlotInput & { id: string; className: string };

/** One dated occurrence of a slot; `status` is only set for lessons. */
export type Occurrence = {
  key: string;
  slotId: string;
  date: string;
  day: number;
  start: string;
  end: string;
  kind: SlotKind;
  title: string;
  classId: string;
  className: string;
  subject: string;
  room: string;
  period: string;
  status: LessonStatus | null;
  lessonId: string | null;
};

// --- Lesson planner (#1237) ----------------------------------------------------------------------

export type Phase = 'starter' | 'main' | 'plenary';

export type LessonState = 'draft' | 'ready' | 'taught';

/** How a part is broken into timed chunks (#1269); '' is the default for its length. */
export type Breakdown = '' | 'none' | 'every-10' | 'every-5' | 'minute';

export type PlanSection = {
  phase: Phase;
  title: string;
  minutes: number;
  teacherNotes: string;
  /** At least this many words; 0 is the default (about 200 for a long main part). */
  words: number;
  breakdown: Breakdown;
};

export type StandardRef = { code: string; text: string };

export type ShapedSection = { phase: Phase; title: string; minutes: number; activity: string; checkForUnderstanding: string };

export type ShapedLesson = {
  sections: ShapedSection[];
  keyVocabulary: string[];
  misconceptions: string[];
  improvements: string[];
};

/** One timed chunk of a stage (#1302); `start` and `end` count from the start of the lesson. */
export type LessonChunk = {
  start: number;
  end: number;
  title?: string;
  teacherDoes?: string;
  pupilsDo?: string;
  modelling?: string;
  questions?: Array<{ question: string; expectedAnswer?: string }>;
  checkForUnderstanding?: string;
  support?: Array<{ who: string; how: string }>;
  extension?: string;
  taGuidance?: string;
  contingency?: string;
};

export type SequenceStep = {
  phase: Phase;
  title: string;
  minutes: number;
  teacherDoes: string;
  pupilsDo: string;
  checkForUnderstanding: string;
  /** Lessons written before #1302 have none. */
  chunks?: LessonChunk[];
};

export type LessonPlan = {
  overview: {
    title: string;
    summary: string;
    learningObjectives: string[];
    successCriteria: string[];
    keyVocabulary: string[];
    priorKnowledge: string;
  };
  sequence: SequenceStep[];
  teacherScript: Array<{ phase: Phase; minutes: number; script: string }>;
  pupilActivities: Array<{ title: string; instructions: string; support: string; challenge: string }>;
  resources: Array<{ name: string; purpose: string }>;
  differentiation: { support: string[]; challenge: string[]; adaptations: Array<{ need: string; adaptation: string }> };
  assessment: {
    questions: Array<{ question: string; answer: string; kind: string }>;
    misconceptions: Array<{ misconception: string; correction: string }>;
    exitTicket: string;
  };
  standards: StandardRef[];
  /** Advice the teacher has not confirmed (#1302). */
  recommendations?: string[];
};

export type QaIssue = { section: string; severity: 'minor' | 'major'; problem: string; correction: string };

/** What a lesson downloads as (#1304): a Word document, PowerPoint slides or a PDF. */
export type LessonFormat = 'docx' | 'pptx' | 'pdf';

export type LessonSummary = {
  id: string;
  classId: string;
  className: string;
  slotId: string;
  date: string;
  status: LessonState;
  step: number;
  title: string;
  subject: string;
  yearGroup: string;
  topic: string;
  duration: number;
  favourite: boolean;
  archived: boolean;
  /** The file the teacher wants (#1304); Download opens on it. */
  outputFormat: LessonFormat;
  hasPlan: boolean;
  /** A reflection has been recorded (#1241). */
  evaluated: boolean;
  updatedAt: string;
  createdAt: string;
};

export type LessonView = LessonSummary & {
  unit: string;
  hubUnitId: number | null;
  hubTopicId: number | null;
  goal: string;
  standards: string;
  sections: PlanSection[];
  resources: string[];
  differentiation: string[];
  assessment: string[];
  instructions: string;
  shape: ShapedLesson | null;
  plan: LessonPlan | null;
  qa: QaIssue[];
  generation: { state: 'idle' | 'running' | 'failed'; percent: number; message: string; error: string };
  evaluation: Evaluation | null;
};

/** What the planner autosaves; every field optional, only what changed is sent. */
export type LessonPatch = Partial<
  Pick<
    LessonView,
    | 'classId'
    | 'slotId'
    | 'date'
    | 'status'
    | 'step'
    | 'title'
    | 'unit'
    | 'hubUnitId'
    | 'topic'
    | 'hubTopicId'
    | 'duration'
    | 'goal'
    | 'standards'
    | 'sections'
    | 'resources'
    | 'differentiation'
    | 'assessment'
    | 'instructions'
    | 'favourite'
    | 'archived'
    | 'outputFormat'
  > & { plan: LessonPlan }
>;

export type PlanTab = 'overview' | 'script' | 'activities' | 'resources' | 'assessment';

// --- Templates (#1239) -------------------------------------------------------------------------

export type BuiltInLayout = 'quick-daily' | 'detailed' | 'guided-mentoring' | 'adaptive' | 'enquiry-discussion' | 'lesson-sequence';

/** One of the platform's own Word layouts; its id is `builtin:<layout>`. */
export type BuiltInTemplate = {
  id: string;
  layout: BuiltInLayout;
  name: string;
  category: string;
  description: string;
  /** The sections its Word file has, in order (#1262). */
  sections: string[];
};

export type TemplateKind = 'docx' | 'pptx';
export type SlotRole = 'fixed' | 'field' | 'clear';
export type SlotMode = 'replace' | 'append' | 'inline';

/** A school's uploaded Word or PowerPoint file, as the list shows it. */
export type TemplateSummary = {
  id: string;
  name: string;
  kind: TemplateKind;
  filename: string;
  status: 'draft' | 'ready';
  scope: 'mine' | 'school';
  /** False for a template the school shared: it can be used, not changed. */
  mine: boolean;
  fieldCount: number;
  /** Parts the AI was unsure about, waiting for the teacher to confirm. */
  toCheck: number;
  slideCount: number;
  /** A filled-in example plan sets the standard the AI writes to (#1262). */
  hasExample: boolean;
  updatedAt: string;
};

/** One piece of text in the file and what LessonStudio does with it. */
export type TemplateSlot = {
  id: string;
  location: string;
  context: string;
  original: string;
  maxChars: number;
  slide: number;
  group: string;
  role: SlotRole;
  field: string | null;
  label: string;
  purpose: string;
  mode: SlotMode;
  confidence: number;
  needsConfirmation: boolean;
};

export type ExampleView = {
  filename: string;
  kind: TemplateKind;
  size: number;
  /** How much text was read, and whether the AI is given only the first part of it. */
  chars: number;
  truncated: boolean;
  uploadedAt: string;
  excerpt: string;
};

export type TemplateView = TemplateSummary & {
  summary: string;
  sections: string[];
  repeatableSlides: number[];
  slots: TemplateSlot[];
  example: ExampleView | null;
};

/** A template read in order for its preview (#1262): headings, lines, tables, slides. */
export type OutlineBlock = {
  kind: 'heading' | 'paragraph' | 'bullet' | 'table' | 'slide' | 'note';
  text: string;
  /** A heading's level (0 is the title); a slide's number. */
  level: number;
  rows: string[][];
};

export type TemplateOutline = { blocks: OutlineBlock[]; truncated: boolean };

export type TemplateList = {
  builtIn: BuiltInTemplate[];
  templates: TemplateSummary[];
  /** The template a Word or PDF download starts from: the teacher's, else the school's, else the platform's. */
  defaultId: string;
  /** The PowerPoint template slides start from (#1319); empty: LessonStudio slides. */
  slidesDefaultId: string;
  schoolDefaultId: string;
  schoolSlidesDefaultId: string;
  canManageSchool: boolean;
};

/** The four defaults, as choosing one returns them. */
export type TemplateDefaults = Pick<TemplateList, 'defaultId' | 'slidesDefaultId' | 'schoolDefaultId' | 'schoolSlidesDefaultId'>;

export type SlotEdit = { id: string; role: SlotRole; field?: string | null; label?: string; mode?: SlotMode };

export type TemplatePatch = {
  name?: string;
  scope?: 'mine' | 'school';
  status?: 'draft' | 'ready';
  slots?: SlotEdit[];
};

/** The text for one part of the file. A copied slide's ids are `copy<n>:<slot id>`. */
export type FilledValue = { id: string; text: string; aiSuggested: boolean };

export type SampleFill = {
  lesson: { id: string; title: string } | null;
  values: FilledValue[];
  copies: number[];
  issues: string[];
};

export type LessonFillValue = FilledValue & {
  label: string;
  field: string | null;
  slide: number;
  maxChars: number;
  copy: boolean;
};

export type LessonFill = {
  template: TemplateSummary;
  values: LessonFillValue[];
  copies: number[];
  issues: string[];
};

// --- Schemes of Learning (#1240) ---------------------------------------------------------------

export type SchemeLayout = 'term-overview' | 'weekly-sequence' | 'inclusive';
export type SchemeStatus = 'draft' | 'ready';

export type SchemeUnit = {
  title: string;
  hubUnitId: number | null;
  topics: Array<{ title: string; hubTopicId: number | null }>;
};

/** What a column of a school's SOL table holds, matched from its heading (#1267). */
export type SolField = 'week' | 'dates' | 'unit' | 'topic' | 'objective' | 'lessons' | 'assessment' | 'support' | 'standards';

export type SolTemplate = {
  id: string;
  name: string;
  filename: string;
  size: number;
  columns: Array<{ index: number; header: string; field: SolField | null }>;
  /** How many columns a download fills. */
  filled: number;
  createdAt: string;
};

export type SchemeSummary = {
  id: string;
  title: string;
  layout: SchemeLayout;
  classId: string;
  className: string;
  subject: string;
  yearGroup: string;
  weekCount: number;
  lessonsPerWeek: number;
  status: SchemeStatus;
  archived: boolean;
  /** True once the AI has planned the weeks. */
  generated: boolean;
  plannedLessons: number;
  totalLessons: number;
  updatedAt: string;
};

export type SchemeStandard = { code: string; text: string; aiSuggested: boolean };

/** One heading of the teacher's own table (#1320): what it holds (null: its own text) and its length. */
export type SchemeColumn = { heading: string; field: SolField | null; words: number };

/** A week's text under one of the teacher's own headings. */
export type SchemeCell = { heading: string; text: string };

export type SchemeWeek = {
  number: number;
  unit: string;
  topic: string;
  objective: string;
  lessons: string[];
  /** The Lesson Planner draft for each lesson, once one has been made. */
  planned: Array<{ id: string; status: LessonState } | null>;
  assessment: string;
  support: string;
  standards: SchemeStandard[];
  /** Text under each of the teacher's own headings, in the table's order (#1320). */
  cells: SchemeCell[];
};

export type SchemeView = SchemeSummary & {
  units: SchemeUnit[];
  startDate: string;
  notes: string;
  standards: string;
  overview: string;
  /** The teacher's table headings (#1320); empty: the layout's own. */
  columns: SchemeColumn[];
  /** The SOL template the headings came from; the download opens on it. */
  solTemplateId: string;
  weeks: SchemeWeek[];
};

export type SchemeDetails = {
  title: string;
  layout: SchemeLayout;
  units: SchemeUnit[];
  weekCount: number;
  lessonsPerWeek: number;
  startDate: string;
  notes: string;
  standards: string;
  columns?: SchemeColumn[];
  solTemplateId?: string;
};

export type SchemeWeekEdit = Partial<Pick<SchemeWeek, 'unit' | 'topic' | 'objective' | 'lessons' | 'assessment' | 'support' | 'cells'>> & { number: number };

export type SchemePatch = Partial<SchemeDetails> & { status?: SchemeStatus; archived?: boolean; week?: SchemeWeekEdit };

// --- Lesson Evaluations (#1241) ---------------------------------------------------------------

export type EvaluationOutcome = 'achieved' | 'mostly' | 'revisit' | 'not-assessed';

export type EvaluationInput = { outcome: EvaluationOutcome; nextTime: string[]; notes: string; useForPlanning: boolean };

export type Evaluation = EvaluationInput & { recordedAt: string };

/** A taught lesson, with its reflection once recorded. */
export type EvaluationRow = LessonSummary & { evaluation: Evaluation | null };

export type EvaluationLists = { awaiting: EvaluationRow[]; previous: EvaluationRow[] };
