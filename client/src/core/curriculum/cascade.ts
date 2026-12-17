import type { CurriculumValue, LearnerDefaults } from './types';

export const YEAR_TO_KEY_STAGE: Record<string, string> = {
  'Year 7': 'KS3',
  'Year 8': 'KS3',
  'Year 9': 'KS3',
  'Year 10': 'KS4',
  'Year 11': 'KS4',
};

export const EXAM_BOARDS = ['AQA', 'Edexcel', 'OCR', 'WJEC'] as const;

const DOWNSTREAM: Record<string, (keyof CurriculumValue)[]> = {
  keyStage: ['yearGroup', 'subjectId', 'unitId', 'topicId', 'skill', 'examBoard'],
  yearGroup: ['subjectId', 'unitId', 'topicId', 'skill'],
  subjectId: ['unitId', 'topicId', 'skill'],
  unitId: ['topicId', 'skill'],
  topicId: ['skill'],
};

export function keyStageForYear(yearGroup?: string): string | undefined {
  if (!yearGroup) return undefined;
  return YEAR_TO_KEY_STAGE[yearGroup];
}

export function showsExamBoard(keyStage?: string): boolean {
  return keyStage === 'KS4';
}

export function applyCascade<K extends keyof CurriculumValue>(
  current: CurriculumValue,
  field: K,
  value: CurriculumValue[K],
): CurriculumValue {
  const next: CurriculumValue = { ...current, [field]: value, weakAreas: false };
  for (const key of DOWNSTREAM[field] ?? []) {
    delete next[key];
  }
  if (field === 'yearGroup' && typeof value === 'string') {
    next.keyStage = keyStageForYear(value) ?? next.keyStage;
    if (next.keyStage !== 'KS4') {
      delete next.examBoard;
    }
  }
  if (field === 'keyStage' && value !== 'KS4') {
    delete next.examBoard;
  }
  return next;
}

export function applyWeakArea(area: CurriculumValue): CurriculumValue {
  return { ...area, weakAreas: true };
}

export function mergeLearnerDefaults(
  value: CurriculumValue,
  defaults?: LearnerDefaults,
): CurriculumValue {
  if (!defaults) return value;
  const next: CurriculumValue = { ...value };
  if (!next.yearGroup && defaults.yearGroup) {
    next.yearGroup = defaults.yearGroup;
    next.keyStage = defaults.keyStage ?? keyStageForYear(defaults.yearGroup) ?? next.keyStage;
  }
  if (!next.keyStage && defaults.keyStage) {
    next.keyStage = defaults.keyStage;
  }
  if (next.subjectId == null && defaults.subjectId != null) {
    next.subjectId = defaults.subjectId;
  }
  return next;
}
