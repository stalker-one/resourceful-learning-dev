import type {
  ClassesResponse,
  ReportsResponse,
  SchoolOverview,
  TeacherAccount,
  TeachersResponse,
} from './types';

export class SchoolHubError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'SchoolHubError';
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
    throw new SchoolHubError(
      response.status,
      body?.code ?? 'SCHOOL_HUB_REQUEST_FAILED',
      body?.message ?? `School Hub request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function getOverview(): Promise<SchoolOverview> {
  return request<SchoolOverview>('/api/school');
}

export function updateSchool(name: string): Promise<{ name: string }> {
  return request<{ name: string }>('/api/school', {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function listTeachers(): Promise<TeachersResponse> {
  return request<TeachersResponse>('/api/school/teachers');
}

export function linkTeacher(email: string): Promise<TeacherAccount> {
  return request<TeacherAccount>('/api/school/teachers', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function unlinkTeacher(id: string): Promise<void> {
  return request<void>(`/api/school/teachers/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function listClasses(): Promise<ClassesResponse> {
  return request<ClassesResponse>('/api/school/classes');
}

export function listReports(): Promise<ReportsResponse> {
  return request<ReportsResponse>('/api/school/reports');
}
