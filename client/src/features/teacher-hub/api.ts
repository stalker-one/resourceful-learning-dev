import type { HomeworkItem, HomeworkType, StudentTally, TaskType } from './homework';
import type { ClassCode, LinkedStudent, ReportsResponse, StudentsResponse } from './types';

export class TeacherHubError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'TeacherHubError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new TeacherHubError(
      response.status,
      body?.code ?? 'TEACHER_HUB_REQUEST_FAILED',
      body?.message ?? `Teacher Hub request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function listStudents(): Promise<StudentsResponse> {
  return request<StudentsResponse>('/api/teacher/students');
}

export async function linkStudent(email: string): Promise<LinkedStudent> {
  return request<LinkedStudent>('/api/teacher/students', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function unlinkStudent(id: string): Promise<void> {
  await request<void>(`/api/teacher/students/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getClassCode(): Promise<ClassCode> {
  return request<ClassCode>('/api/teacher/class');
}

export function rotateClassCode(): Promise<ClassCode> {
  return request<ClassCode>('/api/teacher/class/rotate', { method: 'POST' });
}

export function getReports(): Promise<ReportsResponse> {
  return request<ReportsResponse>('/api/teacher/reports');
}

export type TeacherOverview = {
  stats: {
    studentCount: number;
    learningMinutesWeek: number;
    onTrackCount: number;
    studentTotal: number;
  };
  primaryClass: { id: string; name: string; code: string } | null;
  students: Array<{
    id: string;
    name: string;
    yearGroup: string;
    minutesThisWeek: number;
    tasksCompletedThisWeek: number;
    status: 'on_track' | 'needs_support';
  }>;
  recentActivity: Array<{ studentId: string; studentName: string; label: string; at: string }>;
  attention: TeacherOverview['students'];
};

export async function fetchTeacherOverview(): Promise<TeacherOverview> {
  return request<TeacherOverview>('/api/teacher/overview');
}

export type TeacherWorksheet = {
  id: string;
  title: string | null;
  subtitle: string | null;
  status: string;
  /** What the sheet covers, for the homework picker's filters (#1130). */
  curriculum?: { keyStage?: string; yearGroup?: string } | null;
  difficulty?: string | null;
  lengthMinutes?: number | null;
  assignments: Array<{ studentId: string; dueAt: string | null; assignedAt: string }>;
};

export async function listTeacherWorksheets(): Promise<TeacherWorksheet[]> {
  const data = await request<{ items: TeacherWorksheet[] }>('/api/worksheets?limit=50');
  return (data.items ?? []).filter((item) => item.status === 'ready');
}

export async function assignWorksheetToStudents(
  worksheetId: string,
  studentIds: string[],
  dueAt?: string,
): Promise<{ assigned: number }> {
  return request<{ assigned: number }>(`/api/worksheets/${encodeURIComponent(worksheetId)}/assign`, {
    method: 'POST',
    body: JSON.stringify({ studentIds, ...(dueAt ? { dueAt } : {}) }),
  });
}

/* ---- Homework (#935, draft server contract in #934) ---- */

export function getClassHomework(classroomId: string): Promise<{ homework: HomeworkItem[]; students?: StudentTally[] }> {
  return request(`/api/teacher/classrooms/${encodeURIComponent(classroomId)}/homework`);
}

/** How one student got on with a task (#1192): done, when, and what the platform recorded. */
export type HomeworkOutcome = {
  done: boolean;
  doneAt: string | null;
  /** "Quiz 7/10 (70%) · Stronger · 40 points", "Reviewed 20 cards · knew 15", or null. */
  result: string | null;
  scorePct: number | null;
};

export type HomeworkStudent = HomeworkOutcome & {
  id: string;
  name: string;
  minutesThisWeek: number;
  lastActiveAt: string | null;
};

export type HomeworkDetail = {
  homework: HomeworkItem & { href: string; classroomId: string; classroomName: string };
  students: HomeworkStudent[];
};

export function getHomeworkDetail(homeworkId: string): Promise<HomeworkDetail> {
  return request(`/api/teacher/homework/${encodeURIComponent(homeworkId)}`);
}

export type StudentHomework = {
  student: { id: string; name: string; minutesThisWeek: number; streakDays: number; lastActiveAt: string | null };
  homework: Array<HomeworkItem & HomeworkOutcome & { href: string }>;
};

export function getStudentHomework(classroomId: string, studentId: string): Promise<StudentHomework> {
  return request(`/api/teacher/classrooms/${encodeURIComponent(classroomId)}/students/${encodeURIComponent(studentId)}`);
}

export type CreateHomeworkInput = {
  classroomIds: string[];
  type: HomeworkType;
  resourceId?: string;
  title?: string;
  instructions?: string;
  taskType?: TaskType;
  attachmentUrl?: string;
  /** Left out: every student in each chosen class. */
  studentIds?: string[];
  dueAt?: string;
};

export function createHomework(body: CreateHomeworkInput): Promise<{ homework: HomeworkItem; items: HomeworkItem[]; assigned: number }> {
  return request('/api/teacher/homework', { method: 'POST', body: JSON.stringify(body) });
}

/** A custom task's file (#1049): PDF, Word, PowerPoint or a picture, up to 10 MB. */
export async function uploadHomeworkAttachment(file: File): Promise<{ url: string; name: string }> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/teacher/homework/attachment', { method: 'POST', credentials: 'include', body: form });
  const body = (await res.json().catch(() => ({}))) as { url?: string; name?: string; message?: string };
  if (!res.ok || !body.url) {
    throw new TeacherHubError(res.status, 'HOMEWORK_FILE_FAILED', body.message || 'The file could not be attached');
  }
  return { url: body.url, name: body.name || file.name };
}

export type FlashcardPack = {
  id: string;
  title: string;
  subject: string;
  unit: string;
  keyStage: string;
  yearGroup: string;
  cards: number;
};

export async function listFlashcardPacks(): Promise<FlashcardPack[]> {
  const data = await request<{ decks?: FlashcardPack[] }>('/api/teacher/flashcard-decks');
  return data.decks ?? [];
}

export type PastPaperOption = {
  id: string;
  title: string;
  subjectName: string;
  subject: string;
  yearSeries: string;
  board: string;
  tier: string;
  paperNumber: string;
  gradeName: string;
};

/** The public past-paper list the learner Past Papers page reads. */
export async function listPastPapers(): Promise<PastPaperOption[]> {
  const rows = await request<PastPaperOption[]>('/api/past-papers');
  return Array.isArray(rows) ? rows : [];
}

export type KeyStageOption = { id: string; name: string; grades: { id: string; name: string }[] };

export async function listKeyStages(): Promise<KeyStageOption[]> {
  const rows = await request<KeyStageOption[]>('/api/key-stages');
  return Array.isArray(rows) ? rows : [];
}

export type QuestSubjectOption = { id: string; name?: string; key?: string; unitObjs?: { id: string; name?: string }[] };

export async function listQuestSubjects(gradeId: string): Promise<QuestSubjectOption[]> {
  const data = await request<{ subjects?: QuestSubjectOption[] }>(
    `/api/skillquest/subjects?gradeId=${encodeURIComponent(gradeId)}`,
  );
  return (data.subjects ?? []).filter((s) => s.id);
}

export async function listQuestTopics(subjectId: string, unitId: string): Promise<{ id: string; name: string }[]> {
  const data = await request<{ skills?: { id: string; name?: string }[] }>(
    `/api/skillquest/skills?subjectId=${encodeURIComponent(subjectId)}&unitId=${encodeURIComponent(unitId)}`,
  );
  return (data.skills ?? []).filter((s) => s.id).map((s) => ({ id: s.id, name: s.name || 'Untitled topic' }));
}
