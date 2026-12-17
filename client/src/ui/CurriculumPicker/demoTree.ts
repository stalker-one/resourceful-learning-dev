import { createMemoryLoader } from '../../core/curriculum';
import type { CurriculumOption, CurriculumTopicOption, WeakArea } from '../../core/curriculum';

/** IDs match the JSON examples in docs/tools/*.md and the #14 MSW fixtures. */
export const demoKeyStages: CurriculumOption<string>[] = [
  { id: 'KS3', name: 'Key Stage 3' },
  { id: 'KS4', name: 'Key Stage 4' },
];

export const demoYears: CurriculumOption<string>[] = [
  { id: 'Year 7', name: 'Year 7' },
  { id: 'Year 8', name: 'Year 8' },
  { id: 'Year 9', name: 'Year 9' },
  { id: 'Year 10', name: 'Year 10' },
  { id: 'Year 11', name: 'Year 11' },
];

export const demoSubjects: CurriculumOption<number>[] = [
  { id: 12, name: 'Mathematics' },
  { id: 5, name: 'Biology' },
];

export const demoUnits = [
  { id: 87, name: 'Number', subjectId: 12, keyStageIds: ['KS3'], yearIds: ['Year 7', 'Year 8', 'Year 9'] },
  { id: 88, name: 'Algebra', subjectId: 12, keyStageIds: ['KS4'], yearIds: ['Year 10', 'Year 11'] },
  { id: 50, name: 'Cells', subjectId: 5, keyStageIds: ['KS3'], yearIds: ['Year 7', 'Year 8', 'Year 9'] },
  { id: 51, name: 'Genetics', subjectId: 5, keyStageIds: ['KS4'], yearIds: ['Year 10', 'Year 11'] },
];

export const demoTopics: CurriculumTopicOption[] = [
  { id: 201, name: 'Fractions', unitId: 87, skills: ['Equivalent fractions', 'Adding fractions'] },
  { id: 210, name: 'Cell structure', unitId: 50, skills: ['Identify organelles', 'Compare plant and animal cells'] },
  { id: 211, name: 'Photosynthesis', unitId: 50, skills: ['Word equation', 'Limiting factors'] },
  { id: 431, name: 'Quadratic equations', unitId: 88, skills: ['Quadratic equations'] },
  { id: 432, name: 'Linear equations', unitId: 88, skills: ['Solve linear equations'] },
  { id: 512, name: 'Inheritance', unitId: 51, skills: ['Punnett squares', 'Dominant and recessive'] },
];

export const demoWeakAreas: WeakArea[] = [
  {
    label: 'Quadratic equations',
    keyStage: 'KS4',
    yearGroup: 'Year 10',
    subjectId: 12,
    unitId: 88,
    topicId: 431,
    skill: 'Quadratic equations',
    examBoard: 'AQA',
  },
];

export function createDemoLoader() {
  return createMemoryLoader({
    keyStages: demoKeyStages,
    years: demoYears,
    subjects: demoSubjects,
    units: demoUnits,
    topics: demoTopics,
  });
}
