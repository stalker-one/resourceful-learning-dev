/** WorksheetDocument from docs/tools/worksheet-builder.md. */

export const worksheetCreateRequest = {
  curriculum: {
    keyStage: 'KS4',
    yearGroup: 'Year 10',
    subjectId: 12,
    unitId: 88,
    topicId: 431,
    skill: 'Quadratic equations',
    examBoard: 'AQA',
  },
  purpose: 'practice',
  lengthMinutes: 20,
  difficulty: 'mixed',
  questionMix: 'rl_recommended',
  include: {
    workedExample: true,
    answerSheet: true,
    challenge: true,
    hints: false,
  },
  style: 'colourful',
  notes: 'focus on factorising, include real-life context',
  weakAreas: false,
} as const;

export const worksheetDocument = {
  id: 'ws_quad_20',
  title: 'Quadratic Equations',
  subtitle: 'GCSE Mathematics · Year 10 · AQA',
  meta: {
    topic: 'Algebra',
    skill: 'Quadratic Equations',
    timeMinutes: 20,
    totalMarks: 24,
  },
  objectives: [
    'Solve quadratic equations using factorising',
    'Apply quadratics to a simple real-life context',
  ],
  workedExample: {
    problem: 'Solve x^2 - 5x - 6 = 0',
    steps: [
      'Look for two numbers that multiply to -6 and add to -5',
      'Those numbers are -6 and 1',
      'Factorise as (x - 6)(x + 1) = 0',
      'So x = 6 or x = -1',
    ],
    answer: 'x = 6, x = -1',
  },
  sections: [
    {
      id: 'A',
      title: 'Solve',
      instruction: 'Solve the following quadratic equations.',
      marksEach: '1–2',
      questions: [
        {
          id: '1',
          type: 'short',
          stem: 'x^2 - 5x - 6 = 0',
          latex: true,
          answer: 'x = 6, x = -1',
          marks: 2,
          difficulty: 'foundation',
          solution: ['(x - 6)(x + 1) = 0', 'x = 6 or x = -1'],
          topicRef: 431,
        },
      ],
    },
    {
      id: 'B',
      title: 'Problem solving',
      questions: [
        {
          id: '2',
          type: 'short',
          stem: 'A rectangle is 3 m longer than it is wide. Its area is 40 m². Find the width.',
          latex: false,
          answer: '5 m',
          marks: 3,
          difficulty: 'mixed',
          solution: ['w(w + 3) = 40', 'w^2 + 3w - 40 = 0', '(w + 8)(w - 5) = 0', 'w = 5'],
          topicRef: 431,
        },
      ],
    },
    {
      id: 'C',
      title: 'Challenge',
      questions: [
        {
          id: '3',
          type: 'short',
          stem: 'Solve 2x^2 - 7x - 4 = 0',
          latex: true,
          answer: 'x = 4, x = -1/2',
          marks: 3,
          difficulty: 'higher',
          solution: ['(2x + 1)(x - 4) = 0'],
          topicRef: 431,
        },
      ],
    },
  ],
  footer: {
    challengeYourself: 'Can you solve it without a calculator?',
  },
  provenance: {
    promptVersion: 'v1',
    model: 'mock-gemini',
    cacheKey: 'ws-quad-20-mock',
    validation: {
      rounds: 1,
      checks: ['schema', 'alignment', 'maths', 'duplicates', 'critic'],
    },
  },
};

export const worksheetList = [worksheetDocument];
