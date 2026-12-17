async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'include', ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new Error(body.message || `Request failed (${res.status})`);
  return body as T;
}

export type ClassroomMembership = {
  id: string;
  name: string;
  code: string;
  teacherName?: string;
  joinedAt: string | null;
};

export async function listMyClassrooms(): Promise<ClassroomMembership[]> {
  const data = await request<{ classrooms: ClassroomMembership[] }>('/api/classrooms/memberships');
  return data.classrooms ?? [];
}

export async function joinClassroom(code: string) {
  return request<{ id: string; name: string; code: string; alreadyMember?: boolean }>('/api/classrooms/join', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export type TeacherClassroom = {
  id: string;
  name: string;
  code: string;
  maxStudents: number;
  studentCount: number;
  /** Optional on the Create Class form (#1049). */
  subject?: string;
  yearGroup?: string;
};

/** Year groups offered on the Create Class form (#1049). */
export const CLASS_YEAR_GROUPS = ['EYFS', 'KS1', 'KS2', 'KS3', 'KS4', 'GCSE', 'A Level'] as const;
export type ClassYearGroup = (typeof CLASS_YEAR_GROUPS)[number];

export type ClassroomRosterStudent = {
  id: string;
  name: string;
  email: string;
  yearGroup: string;
  joinedAt: string | null;
};

export async function listTeacherClassrooms(): Promise<TeacherClassroom[]> {
  const data = await request<{ classrooms: TeacherClassroom[] }>('/api/classrooms');
  return data.classrooms ?? [];
}

export async function createClassroom(name: string, extra: { subject?: string; yearGroup?: ClassYearGroup | '' } = {}) {
  const body = {
    name,
    ...(extra.subject?.trim() ? { subject: extra.subject.trim() } : {}),
    ...(extra.yearGroup ? { yearGroup: extra.yearGroup } : {}),
  };
  return request<TeacherClassroom>('/api/classrooms', { method: 'POST', body: JSON.stringify(body) });
}

export async function fetchClassroomRoster(classroomId: string) {
  return request<{ classroom: TeacherClassroom; students: ClassroomRosterStudent[] }>(
    `/api/classrooms/${encodeURIComponent(classroomId)}/students`,
  );
}

export async function resetClassroomCode(classroomId: string) {
  return request<TeacherClassroom>(`/api/classrooms/${encodeURIComponent(classroomId)}/reset-code`, {
    method: 'POST',
  });
}

export async function renameClassroom(classroomId: string, name: string) {
  return request<TeacherClassroom>(`/api/classrooms/${encodeURIComponent(classroomId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function deleteClassroom(classroomId: string) {
  const res = await fetch(`/api/classrooms/${encodeURIComponent(classroomId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || `Request failed (${res.status})`);
  }
}
