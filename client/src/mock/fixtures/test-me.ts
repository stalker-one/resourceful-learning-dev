/** Test Me session from docs/tools/test-me-in-5.md. */

export type MockQuestion = {
  id: string;
  type: 'mcq' | 'short' | 'numeric' | 'true_false';
  stem: string;
  options?: { id: string; label: string }[];
  answer: string;
  marks: number;
  difficulty: 'foundation' | 'mixed' | 'higher';
  explanation: string;
  topicRef: number;
};

export const testMeQuestions: MockQuestion[] = [
  {
    id: 'q1',
    type: 'mcq',
    stem: 'Which organelle controls the cell?',
    options: [
      { id: 'a', label: 'Nucleus' },
      { id: 'b', label: 'Mitochondrion' },
      { id: 'c', label: 'Cell wall' },
      { id: 'd', label: 'Vacuole' },
    ],
    answer: 'a',
    marks: 1,
    difficulty: 'foundation',
    explanation: 'The nucleus holds DNA and controls cell activities.',
    topicRef: 210,
  },
  {
    id: 'q2',
    type: 'true_false',
    stem: 'Plant cells have a cell wall.',
    options: [
      { id: 'true', label: 'True' },
      { id: 'false', label: 'False' },
    ],
    answer: 'true',
    marks: 1,
    difficulty: 'foundation',
    explanation: 'Plant cells have a cellulose cell wall; animal cells do not.',
    topicRef: 210,
  },
  {
    id: 'q3',
    type: 'short',
    stem: 'Name the organelle where photosynthesis happens.',
    answer: 'chloroplast',
    marks: 1,
    difficulty: 'mixed',
    explanation: 'Chloroplasts contain chlorophyll and carry out photosynthesis.',
    topicRef: 210,
  },
  {
    id: 'q4',
    type: 'numeric',
    stem: 'A cell is 0.05 mm long. How many micrometres is that?',
    answer: '50',
    marks: 1,
    difficulty: 'mixed',
    explanation: '1 mm = 1000 µm, so 0.05 × 1000 = 50 µm.',
    topicRef: 210,
  },
  {
    id: 'q5',
    type: 'mcq',
    stem: 'Which structure is found in plant cells but not animal cells?',
    options: [
      { id: 'a', label: 'Mitochondrion' },
      { id: 'b', label: 'Nucleus' },
      { id: 'c', label: 'Chloroplast' },
      { id: 'd', label: 'Cell membrane' },
    ],
    answer: 'c',
    marks: 1,
    difficulty: 'foundation',
    explanation: 'Chloroplasts are for photosynthesis, so they are in plant cells only.',
    topicRef: 210,
  },
];

export const testMeSession = {
  id: 'tm_cells_5',
  mode: 'topic' as const,
  questions: testMeQuestions.map(({ id, type, stem, options, marks, difficulty, explanation, topicRef }) => ({
    id, type, stem, options, marks, difficulty, explanation, topicRef,
  })),
};

export const testMeRecommendation = {
  type: 'worksheet',
  topicId: 210,
  label: 'Cell structure',
  url: '/worksheets/new?keyStage=KS3&yearGroup=Year%207&subjectId=12&unitId=48&topicId=210&topic=Cell+structure',
};
