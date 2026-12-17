import type { WheelSegment } from './types';
import { MAX_SEGMENTS } from './types';

/**
 * What a learner can put on their wheel.
 *
 * Everything comes from the Resource Hub mirror through `/api/curriculum/*`, never from a list
 * in here: the wheel can only offer what their year is actually taught. A "topic" on screen is a
 * curriculum unit — "Algebra", "Forces" — which is the grain the client's design chips show.
 */

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { credentials: 'include', signal });
  if (!response.ok) throw new Error(`Curriculum request failed (${response.status})`);
  return response.json() as Promise<T>;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && value !== '') search.set(key, String(value));
  });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

export type RouletteSubjectOption = { id: number; name: string };

export async function loadSubjectOptions(
  position: { keyStage?: string; yearGroup?: string },
  signal?: AbortSignal,
): Promise<RouletteSubjectOption[]> {
  const rows = await getJson<Array<{ id: number; name: string }>>(
    `/api/curriculum/subjects${query(position)}`,
    signal,
  );
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

/** The topics on offer for one subject, as segments ready to drop onto the wheel. */
export async function loadSegmentOptions(
  subject: RouletteSubjectOption,
  position: { keyStage?: string; yearGroup?: string },
  signal?: AbortSignal,
): Promise<WheelSegment[]> {
  const rows = await getJson<Array<{ id: number; name: string }>>(
    `/api/curriculum/units${query({ subjectId: subject.id, ...position })}`,
    signal,
  );
  return rows.map((row) => ({
    unitId: row.id,
    unitName: tidy(row.name),
    subjectId: subject.id,
    subjectName: subject.name,
  }));
}

/** Curriculum units arrive as "UNIT 1: Number and place value"; the wheel wants the name. */
export function tidy(name: string): string {
  return name.replace(/^\s*unit\s*\d+\s*[:.\-–]\s*/i, '').trim() || name.trim();
}

export function hasSegment(segments: WheelSegment[], unitId: number): boolean {
  return segments.some((segment) => segment.unitId === unitId);
}

export function addSegment(segments: WheelSegment[], segment: WheelSegment): WheelSegment[] {
  if (hasSegment(segments, segment.unitId) || segments.length >= MAX_SEGMENTS) return segments;
  return [...segments, segment];
}

export function removeSegment(segments: WheelSegment[], unitId: number): WheelSegment[] {
  return segments.filter((segment) => segment.unitId !== unitId);
}

export function subjectIdsOf(segments: WheelSegment[]): number[] {
  return [...new Set(segments.map((segment) => segment.subjectId))];
}

/** "Surprise me": a wheel built for the learner, spread across the subjects they are taught. */
export function surpriseWheel(pools: WheelSegment[][], size = 5): WheelSegment[] {
  const wheel: WheelSegment[] = [];
  const queues = pools.map((pool) => [...pool].sort(() => Math.random() - 0.5));
  let index = 0;
  while (wheel.length < size && queues.some((queue) => queue.length > 0)) {
    const queue = queues[index % queues.length];
    const next = queue.shift();
    if (next && !hasSegment(wheel, next.unitId)) wheel.push(next);
    index += 1;
  }
  return wheel;
}

/** Two or three letters that read as the subject on a small wheel segment. */
export function iconFor(name: string): string {
  const known: Record<string, string> = {
    maths: '∑',
    mathematics: '∑',
    biology: 'Bio',
    chemistry: 'Che',
    physics: 'Phy',
    science: 'Sci',
    english: 'Eng',
    history: 'His',
    geography: 'Geo',
  };
  const key = name.trim().toLowerCase();
  if (known[key]) return known[key];
  const words = name.trim().split(/\s+/);
  if (words.length > 1) return words.map((word) => word[0]).join('').slice(0, 3).toUpperCase();
  return name.slice(0, 3);
}

/**
 * Flat, vivid wheel colours (#559) — solid and distinct like the product mock, saturated enough
 * to carry bold white type. Adjacent entries are chosen to contrast at 3–5 segments.
 */
export const SEGMENT_COLOURS = [
  '#16bdd4', // cyan
  '#8b5cf6', // violet
  '#22c55e', // green
  '#fb8c3b', // orange
  '#fbbf24', // amber
  '#f43f6e', // rose
  '#10b5a6', // teal
  '#6366f1', // indigo
];
