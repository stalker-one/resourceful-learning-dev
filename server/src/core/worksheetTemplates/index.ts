import { WorksheetTemplate, toEngine, type WorksheetTemplateDoc } from './model.js';

export * from './model.js';

export const FEATURE = 'worksheet-builder';

/**
 * Which template a worksheet is printed with (#200).
 *
 * Most specific first: a template for this school, key stage, year group *and* subject beats one
 * for the key stage alone, which beats the school's default for that key stage, which beats the
 * platform default. Nothing matching at all is not an error — the engine's key-stage tokens are
 * the answer, and the renderer already knows them.
 */
export type TemplateScope = {
  schoolId?: string | null;
  keyStage: string;
  yearGroup?: string;
  subjectId?: number | null;
};

function score(doc: WorksheetTemplateDoc, scope: TemplateScope): number {
  let points = 0;
  if (doc.schoolId) points += 8; // a school's own beats the platform default
  if (doc.subjectId != null && doc.subjectId === scope.subjectId) points += 4;
  if (doc.yearGroup && doc.yearGroup === scope.yearGroup) points += 2;
  if (doc.isDefault) points += 1;
  return points;
}

/** Every template that could apply, most specific first. */
export async function candidates(scope: TemplateScope): Promise<WorksheetTemplateDoc[]> {
  const rows = await WorksheetTemplate.find({
    keyStage: scope.keyStage,
    $or: [{ schoolId: scope.schoolId ?? null }, { schoolId: null }],
  });
  return rows
    .filter((doc) => !doc.yearGroup || doc.yearGroup === (scope.yearGroup ?? ''))
    .filter((doc) => doc.subjectId == null || doc.subjectId === (scope.subjectId ?? null))
    .sort((a, b) => score(b, scope) - score(a, scope));
}

export async function resolveTemplate(scope: TemplateScope): Promise<WorksheetTemplateDoc | null> {
  const [best] = await candidates(scope);
  return best ?? null;
}

/** The payload the engine receives with a render request, or undefined when nothing applies. */
export async function templateForEngine(
  scope: TemplateScope,
): Promise<Record<string, unknown> | undefined> {
  const doc = await resolveTemplate(scope);
  return doc ? toEngine(doc) : undefined;
}

/** A school may keep its own templates; only a platform admin may touch the platform default. */
export function canEdit(role: string | undefined, schoolId: string | null): boolean {
  if (role === 'platform_admin') return true;
  return schoolId !== null && (role === 'school_admin' || role === 'teacher');
}

export function canSee(
  role: string | undefined,
  ownSchoolId: string | undefined,
  templateSchoolId: string | null,
): boolean {
  if (role === 'platform_admin') return true;
  return templateSchoolId === null || templateSchoolId === ownSchoolId;
}
