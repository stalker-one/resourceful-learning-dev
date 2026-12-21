import { api } from './client';

// Real curriculum from the Resource Hub, proxied by the server at /api/curriculum/* (public).
// Shapes: server/src/modules/curriculum/index.ts.
export type Option<Id extends string | number = number> = { id: Id; name: string };
export type CUnit = Option & { subjectId: number; topicCount: number };
export type CTopic = Option & { unitId: number; skills: string[] };
export type CTopicDetail = Record<string, unknown> & { id?: number; name?: string; title?: string; objectives?: unknown[] };

const q = (p: Record<string, string | number | undefined>) => {
  const s = Object.entries(p).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return s ? `?${s}` : '';
};

export const keyStageForYear = (year: number) => (year <= 2 ? 'KS1' : year <= 6 ? 'KS2' : year <= 9 ? 'KS3' : year <= 11 ? 'KS4' : 'KS5');

export const listYears = (keyStage: string) => api<Option<string>[]>(`/curriculum/years${q({ keyStage })}`);
export const listSubjects = (p: { keyStage?: string; yearGroup?: string }) => api<Option[]>(`/curriculum/subjects${q(p)}`);
export const listUnits = (p: { subjectId: number; keyStage?: string; yearGroup?: string }) => api<CUnit[]>(`/curriculum/units${q(p)}`);
export const listTopics = (p: { unitId: number }) => api<CTopic[]>(`/curriculum/topics${q(p)}`);
export const getTopic = (id: number) => api<CTopicDetail>(`/curriculum/topics/${id}`);

/** Resolve the hub's year code for a school year number ("Year 7", or "GCSE" for years 10-11). */
export function matchYear(years: Option<string>[], year: number): Option<string> | undefined {
  const names = [`Year ${year}`, year === 10 || year === 11 ? 'GCSE' : '', year >= 12 ? 'A Level' : ''].filter(Boolean).map((n) => n.toLowerCase());
  return years.find((y) => names.includes(y.name.toLowerCase())) ?? years.find((y) => names.includes(y.id.toLowerCase()));
}

export const objectiveText = (o: unknown): string =>
  typeof o === 'string' ? o : o && typeof o === 'object' && 'text' in o ? String((o as { text: unknown }).text) : '';
