/**
 * Types for the Worksheet Builder feature, aligned with server/src/modules/worksheets/schemas.ts
 * and the engine's WorksheetDocument (docs/tools/worksheet-builder.md).
 */

import type { CurriculumLabels, CurriculumValue } from '../../core/curriculum';

// ---------- Enums and constants ----------

export const WORKSHEET_PURPOSES = ['practice', 'homework', 'revision', 'assessment'] as const;
export type WorksheetPurpose = (typeof WORKSHEET_PURPOSES)[number];

export const WORKSHEET_DIFFICULTIES = ['foundation', 'mixed', 'higher'] as const;
export type WorksheetDifficulty = (typeof WORKSHEET_DIFFICULTIES)[number];

export const QUESTION_MIXES = ['rl_recommended', 'mcq', 'short', 'exam_style', 'mixed'] as const;
export type QuestionMix = (typeof QUESTION_MIXES)[number];

export const WORKSHEET_STYLES = ['printer_friendly', 'colourful'] as const;
export type WorksheetStyle = (typeof WORKSHEET_STYLES)[number];

export const WORKSHEET_STATUSES = ['queued', 'running', 'ready', 'failed'] as const;
export type WorksheetStatus = (typeof WORKSHEET_STATUSES)[number];

// ---------- Request types (aligned with server worksheetInputSchema) ----------

export type WorksheetInclude = {
  workedExample: boolean;
  answerSheet: boolean;
  challenge: boolean;
  hints: boolean;
  /** Absent leaves the "how did you find this?" panel to the key stage. */
  selfAssessment?: boolean;
};

/** How the questions are asked. `questionMix` on the wire is derived from this and `mixTypes`. */
export type QuestionStyle = 'smart' | 'practice' | 'exam';

export type CurriculumRef = {
  keyStage: string;
  yearGroup: string;
  subjectId: number;
  unitId?: number;
  /** Absent when the sheet covers the whole unit (#1124); `unitId` then says which. */
  topicId?: number;
  skill?: string;
  examBoard?: string;
};

export type WorksheetInput = {
  curriculum: CurriculumRef;
  purpose: WorksheetPurpose;
  lengthMinutes: number;
  difficulty: WorksheetDifficulty;
  questionMix: QuestionMix;
  include: WorksheetInclude;
  style: WorksheetStyle;
  notes: string;
  weakAreas: boolean;
};

// ---------- Draft (client-side wizard state) ----------

export type WorksheetDraft = {
  step: 1 | 2 | 3;
  curriculum: CurriculumValue;
  labels: CurriculumLabels;
  purpose: WorksheetPurpose;
  lengthMinutes: 10 | 20 | 30 | 'custom';
  customMinutes: number;
  difficulty: WorksheetDifficulty;
  questionStyle: QuestionStyle;
  /** Blend the formats — pictures, word problems, fill in the blanks. */
  mixTypes: boolean;
  include: WorksheetInclude;
  style: WorksheetStyle;
  notes: string;
};

export const EMPTY_DRAFT: WorksheetDraft = {
  step: 1,
  curriculum: {},
  labels: {},
  purpose: 'practice',
  lengthMinutes: 20,
  customMinutes: 25,
  difficulty: 'mixed',
  questionStyle: 'smart',
  mixTypes: true,
  include: {
    workedExample: false,
    answerSheet: true,
    challenge: true,
    hints: false,
    selfAssessment: false,
  },
  style: 'colourful',
  notes: '',
};

// ---------- Response types (aligned with server serializeWorksheet) ----------

export type WorksheetQuestion = {
  id: string;
  type: string;
  stem: string;
  latex?: boolean;
  options?: string[];
  correctIndex?: number;
  answer?: string;
  expression?: string;
  marks?: number;
  difficulty?: string;
  solution?: string[];
  hint?: string;
  topicRef?: number;
};

export type WorksheetSection = {
  id: string;
  title: string;
  instruction?: string;
  marksEach?: string;
  questions: WorksheetQuestion[];
};

export type WorksheetMeta = {
  topic: string;
  skill: string | null;
  timeMinutes: number;
  totalMarks: number;
  questionCount?: number;
};

export type WorksheetDocument = {
  id: string;
  title: string;
  subtitle: string;
  meta: WorksheetMeta;
  objectives: string[];
  workedExample?: { problem: string; steps: string[]; answer: string };
  sections: WorksheetSection[];
  footer?: { challengeYourself?: string };
  provenance?: {
    promptVersion: string;
    model: string;
    cacheKey: string;
    cached?: boolean;
    validation?: { rounds: number; checks: string[]; advisory?: string[] };
  };
};

export type WorksheetAssignment = {
  studentId: string;
  assignedBy: string;
  assignedAt: string;
  dueAt: string | null;
  message: string | null;
};

export type WorksheetError = {
  code: string;
  message: string;
};

/** The shape returned by GET /api/worksheets/:id (with or without document). */
export type WorksheetRecord = {
  id: string;
  status: WorksheetStatus;
  title: string | null;
  subtitle: string | null;
  meta: WorksheetMeta | null;
  curriculum: CurriculumRef;
  purpose: WorksheetPurpose;
  lengthMinutes: number;
  difficulty: WorksheetDifficulty;
  style: WorksheetStyle;
  jobId: string | null;
  error: WorksheetError | null;
  assignments: WorksheetAssignment[];
  readyAt: string | null;
  createdAt: string;
  updatedAt: string;
  document?: WorksheetDocument | null;
};

/** The shape returned by GET /api/worksheets (list). */
export type WorksheetListItem = {
  id: string;
  status: WorksheetStatus;
  title: string | null;
  subtitle: string | null;
  /** The cover generated for this topic (#984). Null until one exists; the motif stands in. */
  titleImage?: string | null;
  meta: WorksheetMeta | null;
  curriculum: CurriculumRef;
  purpose: WorksheetPurpose;
  lengthMinutes: number;
  difficulty: WorksheetDifficulty;
  style: WorksheetStyle;
  jobId: string | null;
  error: WorksheetError | null;
  assignments: WorksheetAssignment[];
  readyAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorksheetListResponse = {
  items: WorksheetListItem[];
  page: number;
  limit: number;
  total: number;
};

/** The shape returned by POST /api/worksheets. */
export type CreateWorksheetResponse = {
  id: string;
  jobId: string;
  status: WorksheetStatus;
};

/** The shape returned by GET /api/worksheets/quota. */
export type QuotaResponse = {
  used: number;
  limit: number | null;
  remaining: number | null;
  resetsAt: string;
  /** `free` when there is no active package — generate is refused (#887). */
  plan: string;
};

// ---------- SSE progress events ----------

export type WorksheetProgressEvent = {
  stage: string;
  percent: number;
  message?: string;
};

export type WorksheetDoneEvent = {
  id: string;
  status: 'ready';
  document?: WorksheetDocument;
};

export type WorksheetFailedEvent = {
  id: string;
  status: 'failed';
  error?: WorksheetError;
};

// ---------- List query params ----------

export type WorksheetListQuery = {
  scope?: 'mine' | 'assigned';
  status?: WorksheetStatus;
  subjectId?: number;
  keyStage?: string;
  yearGroup?: string;
  /** Matches the title or the topic. */
  q?: string;
  page?: number;
  limit?: number;
};

/**
 * A rendered sheet: the printed page as HTML, and how many pages it prints as.
 *
 * `pages` is `null` where the renderer could not say — a host without the PDF libraries can
 * still produce the page, and a preview is better off without the number than broken (#298).
 */
export type PrintedSheet = {
  html: string;
  pages: number | null;
};
