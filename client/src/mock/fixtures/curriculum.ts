/** KS3/KS4 Maths + Biology tree. IDs match the JSON examples in docs/tools/*.md. */

export type CurriculumKeyStage = {
  id: string;
  name: string;
};

export type CurriculumYear = {
  id: string;
  name: string;
  keyStageId: string;
};

export type CurriculumSubject = {
  id: number;
  name: string;
  keyStageIds: string[];
  yearIds: string[];
};

export type CurriculumUnit = {
  id: number;
  name: string;
  subjectId: number;
  keyStageIds: string[];
  yearIds: string[];
};

export type CurriculumTopic = {
  id: number;
  name: string;
  unitId: number;
  skills: string[];
};

export const curriculumKeyStages: CurriculumKeyStage[] = [
  { id: 'KS3', name: 'Key Stage 3' },
  { id: 'KS4', name: 'Key Stage 4' },
];

export const curriculumYears: CurriculumYear[] = [
  { id: 'Year 7', name: 'Year 7', keyStageId: 'KS3' },
  { id: 'Year 8', name: 'Year 8', keyStageId: 'KS3' },
  { id: 'Year 9', name: 'Year 9', keyStageId: 'KS3' },
  { id: 'Year 10', name: 'Year 10', keyStageId: 'KS4' },
  { id: 'Year 11', name: 'Year 11', keyStageId: 'KS4' },
];

export const curriculumSubjects: CurriculumSubject[] = [
  {
    id: 12,
    name: 'Mathematics',
    keyStageIds: ['KS3', 'KS4'],
    yearIds: ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11'],
  },
  {
    id: 5,
    name: 'Biology',
    keyStageIds: ['KS3', 'KS4'],
    yearIds: ['Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11'],
  },
];

export const curriculumUnits: CurriculumUnit[] = [
  {
    id: 87,
    name: 'Number',
    subjectId: 12,
    keyStageIds: ['KS3'],
    yearIds: ['Year 7', 'Year 8', 'Year 9'],
  },
  {
    id: 88,
    name: 'Algebra',
    subjectId: 12,
    keyStageIds: ['KS4'],
    yearIds: ['Year 10', 'Year 11'],
  },
  {
    id: 50,
    name: 'Cells',
    subjectId: 5,
    keyStageIds: ['KS3'],
    yearIds: ['Year 7', 'Year 8', 'Year 9'],
  },
  {
    id: 51,
    name: 'Genetics',
    subjectId: 5,
    keyStageIds: ['KS4'],
    yearIds: ['Year 10', 'Year 11'],
  },
  {
    id: 89,
    name: 'Geometry',
    subjectId: 12,
    keyStageIds: ['KS3'],
    yearIds: ['Year 7', 'Year 8', 'Year 9'],
  },
  {
    id: 52,
    name: 'Ecology',
    subjectId: 5,
    keyStageIds: ['KS3'],
    yearIds: ['Year 7', 'Year 8', 'Year 9'],
  },
];

export const curriculumTopics: CurriculumTopic[] = [
  { id: 201, name: 'Fractions', unitId: 87, skills: ['Equivalent fractions', 'Adding fractions'] },
  { id: 210, name: 'Cell structure', unitId: 50, skills: ['Identify organelles', 'Compare plant and animal cells'] },
  { id: 211, name: 'Photosynthesis', unitId: 50, skills: ['Word equation', 'Limiting factors'] },
  { id: 431, name: 'Quadratic equations', unitId: 88, skills: ['Quadratic equations'] },
  { id: 432, name: 'Linear equations', unitId: 88, skills: ['Solve linear equations'] },
  { id: 512, name: 'Inheritance', unitId: 51, skills: ['Punnett squares', 'Dominant and recessive'] },
];

export function yearsFor(keyStage?: string): CurriculumYear[] {
  if (!keyStage) return curriculumYears;
  return curriculumYears.filter((year) => year.keyStageId === keyStage);
}

export function subjectsFor(keyStage?: string, yearGroup?: string): CurriculumSubject[] {
  return curriculumSubjects.filter((subject) => {
    const keyOk = !keyStage || subject.keyStageIds.includes(keyStage);
    const yearOk = !yearGroup || subject.yearIds.includes(yearGroup);
    return keyOk && yearOk;
  });
}

export function unitsFor(subjectId?: number, keyStage?: string, yearGroup?: string): CurriculumUnit[] {
  return curriculumUnits.filter((unit) => {
    const subjectOk = subjectId == null || unit.subjectId === subjectId;
    const keyOk = !keyStage || unit.keyStageIds.includes(keyStage);
    const yearOk = !yearGroup || unit.yearIds.includes(yearGroup);
    return subjectOk && keyOk && yearOk;
  });
}

export function topicsFor(unitId?: number): CurriculumTopic[] {
  if (unitId == null) return curriculumTopics;
  return curriculumTopics.filter((topic) => topic.unitId === unitId);
}
