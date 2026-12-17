/**
 * The sample lesson a template preview is filled with when the teacher has not written a lesson
 * yet (#1239, slide 39 "Generate sample lesson"). It is only ever shown as a preview, labelled as
 * a sample, and never saved as one of the teacher's lessons.
 */

export const SAMPLE_META = {
  title: 'Impressionism: capturing light and colour',
  className: 'Sample class',
  subject: 'Art and design',
  yearGroup: 'Year 8',
  date: '',
  durationMinutes: 60,
  goal: 'Identify key features of Impressionism and use broken colour to show light.',
  teacherStandards: '',
  teacherName: '',
  schoolName: '',
  paperSize: 'A4',
  pupilCount: 0,
};

export const SAMPLE_PLAN = {
  overview: {
    title: 'Impressionism: capturing light and colour',
    summary: 'Pupils compare two paintings, learn how Impressionists showed light, then paint a quick study.',
    learningObjectives: [
      'Identify three features of Impressionist painting.',
      'Use broken colour and visible brushstrokes to show light.',
    ],
    successCriteria: [
      'I can name three features of Impressionism.',
      'I can use short, visible brushstrokes of pure colour.',
      'I can explain how my study shows light at one moment.',
    ],
    keyVocabulary: ['Impressionism', 'broken colour', 'en plein air', 'complementary colours'],
    priorKnowledge: 'Colour wheel and primary, secondary and complementary colours.',
  },
  sequence: [
    {
      phase: 'starter',
      title: 'Compare two paintings',
      minutes: 10,
      teacherDoes: 'Shows a Realist and an Impressionist painting side by side and asks what is different.',
      pupilsDo: 'Discuss in pairs and note two differences on mini whiteboards.',
      checkForUnderstanding: 'Cold-call three pairs for one difference each.',
    },
    {
      phase: 'main',
      title: 'Model broken colour',
      minutes: 15,
      teacherDoes: 'Demonstrates short strokes of pure colour placed side by side, thinking aloud.',
      pupilsDo: 'Watch, then try three practice strokes in their sketchbooks.',
      checkForUnderstanding: 'Thumbs up or down: are the colours mixed on the palette or on the paper?',
    },
    {
      phase: 'main',
      title: 'Light study',
      minutes: 25,
      teacherDoes: 'Circulates, giving live feedback against the success criteria.',
      pupilsDo: 'Paint a small study of a window or tree in sunlight using broken colour.',
      checkForUnderstanding: 'Pupils check their study against criterion 2 with a partner.',
    },
    {
      phase: 'plenary',
      title: 'Gallery walk',
      minutes: 10,
      teacherDoes: 'Leads a short gallery walk and asks which studies show light most clearly.',
      pupilsDo: 'Leave one sticky-note comment on a classmate’s study.',
      checkForUnderstanding: 'Exit ticket: name one feature of Impressionism you used today.',
    },
  ],
  teacherScript: [],
  pupilActivities: [
    {
      title: 'Light study',
      instructions: 'Paint a window or a tree in sunlight with short strokes of pure colour.',
      support: 'Use the colour strip card to choose three colours.',
      challenge: 'Add complementary colours in the shadows.',
    },
  ],
  resources: [
    { name: 'Two painting prints', purpose: 'Starter comparison' },
    { name: 'Ready-mix paints and short brushes', purpose: 'Light study' },
  ],
  differentiation: {
    support: ['Colour strip card with three suggested colours.'],
    challenge: ['Use complementary colours to show shadow.'],
    adaptations: [],
  },
  assessment: {
    questions: [
      { question: 'Name three features of Impressionism.', answer: 'Visible brushstrokes, light, everyday scenes.', kind: 'recall' },
    ],
    misconceptions: [
      { misconception: 'Impressionist paintings are unfinished.', correction: 'The loose style is deliberate, to capture a moment of light.' },
    ],
    exitTicket: 'Name one feature of Impressionism you used today.',
  },
  standards: [],
};
