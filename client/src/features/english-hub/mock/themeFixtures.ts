import type { Quiz, Theme, ThemesResponse, ThemeSummary } from '../types';

/**
 * Macbeth's themes as the #923 contract will return them. Ambition is a complete study; the other
 * themes are short stand-ins until the AI import (#924) fills them. Images are empty: admins add them.
 */

export const mockThemeSummaries: ThemeSummary[] = [
  {
    key: 'ambition',
    title: 'Ambition',
    summary: 'The desire for power that drives Macbeth towards destruction.',
    icon: 'ambition',
    imageUrl: '',
    characters: ['Macbeth', 'Lady Macbeth'],
  },
  {
    key: 'guilt',
    title: 'Guilt',
    summary: 'The emotional and mental torment that follows their crimes.',
    icon: 'guilt',
    imageUrl: '',
    characters: ['Macbeth', 'Lady Macbeth'],
  },
  {
    key: 'power-and-kingship',
    title: 'Power & Kingship',
    summary: 'What makes a good ruler, and how power can be abused.',
    icon: 'power',
    imageUrl: '',
    characters: ['Macbeth', 'Duncan'],
  },
  {
    key: 'fate-vs-free-will',
    title: 'Fate vs Free Will',
    summary: 'Whether Macbeth’s future is controlled by prophecy or by his own choices.',
    icon: 'fate',
    imageUrl: '',
    characters: ['Macbeth', 'The Witches'],
  },
  {
    key: 'appearance-vs-reality',
    title: 'Appearance vs Reality',
    summary: 'How characters hide their true intentions behind a false appearance.',
    icon: 'appearance',
    imageUrl: '',
    characters: ['Macbeth', 'Lady Macbeth'],
  },
  {
    key: 'the-supernatural',
    title: 'The Supernatural',
    summary: 'The influence of the witches and other supernatural forces on events.',
    icon: 'supernatural',
    imageUrl: '',
    characters: ['The Witches', 'Macbeth'],
  },
  {
    key: 'violence-and-tyranny',
    title: 'Violence & Tyranny',
    summary: 'How violence creates more violence, leading to fear, chaos and disorder.',
    icon: 'violence',
    imageUrl: '',
    characters: ['Macbeth', 'Macduff'],
  },
  {
    key: 'gender-and-masculinity',
    title: 'Gender & Masculinity',
    summary: 'How ideas about masculinity influence characters’ decisions and behaviour.',
    icon: 'gender',
    imageUrl: '',
    characters: ['Macbeth', 'Lady Macbeth'],
  },
];

export const mockThemesRecommended: ThemesResponse['recommended'] = {
  themeKey: 'ambition',
  reason: 'Start with “Ambition”: it connects to many of the play’s biggest ideas.',
};

const AMBITION: Theme = {
  ...mockThemeSummaries[0],
  tagline: 'How the desire for power leads to Macbeth’s downfall.',
  overview: {
    whatIs:
      'Ambition is a strong desire to achieve power, status or success. In Macbeth, it becomes dangerous when Macbeth lets his ambition override his morality, leading him to murder, paranoia and ultimately his downfall.',
    imageUrl: '',
    bigIdeas: [
      {
        title: 'The Spark',
        text: 'The witches’ prophecy introduces the possibility of kingship, awakening Macbeth’s desire for power.',
        imageUrl: '',
      },
      {
        title: 'Takes Control',
        text: 'Macbeth chooses to murder Duncan and uses more violence to keep his position.',
        imageUrl: '',
      },
      {
        title: 'The Destruction',
        text: 'His ambition isolates him, causes his undoing and eventually leads to his defeat and death.',
        imageUrl: '',
      },
    ],
    bigQuestion: 'Is ambition itself dangerous, or is it what Macbeth chooses to do with it?',
  },
  tracker: {
    intro: 'See how strongly ambition drives each act, and where to read the moments that matter.',
    stages: [
      {
        actKey: 'act-1',
        label: 'Act 1',
        title: 'Ambition Awakens',
        text: 'The prophecy plants the idea of kingship; Lady Macbeth pushes Macbeth to act on it.',
        level: 4,
        sceneKey: '1-7',
        sceneLabel: 'Act 1, Scene 7',
      },
      {
        actKey: 'act-2',
        label: 'Act 2',
        title: 'Ambition Acts',
        text: 'Macbeth murders Duncan; ambition wins over conscience, but guilt follows at once.',
        level: 5,
        sceneKey: '2-2',
        sceneLabel: 'Act 2, Scene 2',
      },
      {
        actKey: 'act-3',
        label: 'Act 3',
        title: 'Ambition Becomes Fear',
        text: 'Holding the crown matters more than winning it, so Macbeth has Banquo killed.',
        level: 4,
        sceneKey: '3-1',
        sceneLabel: 'Act 3, Scene 1',
      },
      {
        actKey: 'act-4',
        label: 'Act 4',
        title: 'Ambition Turns to Tyranny',
        text: 'Macbeth acts on impulse and murders Macduff’s family to protect his throne.',
        level: 3,
        sceneKey: '4-1',
        sceneLabel: 'Act 4, Scene 1',
      },
      {
        actKey: 'act-5',
        label: 'Act 5',
        title: 'Ambition Destroyed',
        text: 'Empty and isolated, Macbeth sees that the power he chased has made life meaningless.',
        level: 2,
        sceneKey: '5-5',
        sceneLabel: 'Act 5, Scene 5',
      },
    ],
  },
  evidence: {
    quotes: [
      {
        stage: 'The Beginning',
        text: 'Stars, hide your fires; Let not light see my black and deep desires.',
        speaker: 'Macbeth',
        sceneKey: '1-4',
        sceneLabel: 'Act 1, Scene 4',
        meaning: 'Macbeth wants to hide his dangerous ambitions from others.',
        method: 'Light and darkness imagery suggests his ambition is shameful and sinister.',
        whyItMatters: 'It shows Macbeth already recognises that his desire for power is morally wrong.',
        imageUrl: '',
      },
      {
        stage: 'The Turning Point',
        text: 'I have no spur To prick the sides of my intent, but only Vaulting ambition.',
        speaker: 'Macbeth',
        sceneKey: '1-7',
        sceneLabel: 'Act 1, Scene 7',
        meaning: 'Macbeth admits that ambition alone is pushing him towards murder.',
        method: 'An extended horse-riding metaphor (“spur”, “prick”) presents ambition as a force that drives him on.',
        whyItMatters: 'It makes clear that Macbeth chooses to act because of his own ambition, not only the witches.',
        imageUrl: '',
      },
      {
        stage: 'The Consequences',
        text: 'To be thus is nothing, but to be safely thus.',
        speaker: 'Macbeth',
        sceneKey: '3-1',
        sceneLabel: 'Act 3, Scene 1',
        meaning: 'Being king means little unless Macbeth feels secure in his power.',
        method: 'The contrast between “nothing” and “safely” highlights his growing fear and insecurity.',
        whyItMatters: 'It shows ambition turning into paranoia, as Macbeth fears losing what he has gained.',
        imageUrl: '',
      },
    ],
    characters: [
      { characterKey: 'macbeth', name: 'Macbeth', imageUrl: '' },
      { characterKey: 'lady-macbeth', name: 'Lady Macbeth', imageUrl: '' },
    ],
    charactersNote:
      'Macbeth and Lady Macbeth both show ambition, but their attitudes and experiences develop differently.',
    relatedThemes: [
      { themeKey: 'power-and-kingship', title: 'Power & Kingship' },
      { themeKey: 'guilt', title: 'Guilt' },
      { themeKey: 'fate-vs-free-will', title: 'Fate vs Free Will' },
      { themeKey: 'appearance-vs-reality', title: 'Appearance vs Reality' },
    ],
    context:
      'Jacobean beliefs about kingship and the serious consequences of regicide make Macbeth’s ambition especially dangerous to the audience.',
  },
  keyScenes: [
    { sceneKey: '1-4', label: 'A1S4' },
    { sceneKey: '1-7', label: 'A1S7' },
    { sceneKey: '3-1', label: 'A3S1' },
  ],
  exam: {
    board: 'AQA Style',
    question: 'Starting with this extract, explore how Shakespeare presents ambition in Macbeth.',
    marks: 30,
    extractSceneKey: '1-7',
    stronger: {
      basic: 'Macbeth is ambitious because he wants to become king.',
      stronger:
        'Shakespeare presents Macbeth’s ambition as increasingly destructive. Although he initially recognises the moral consequences of murder, his desire for power gradually overwhelms his judgement, leading to tyranny and downfall.',
      why: [
        'Shows how ambition develops over time.',
        'Uses more precise, analytical language.',
        'Links ambition to consequences (tyranny and downfall).',
      ],
    },
    modelParagraph:
      'Shakespeare presents ambition as a powerful and destructive force that consumes Macbeth. In Act 1, he admits “I have no spur to prick the sides of my intent, but only vaulting ambition”, using an extended metaphor to show that his ambition is the driving force behind his decision to murder. The adjective “vaulting” suggests his ambition is reckless and uncontrolled, leading to his moral and eventual downfall.',
    takeaways: [
      'Make a clear argument about ambition.',
      'Use a precise quotation.',
      'Explain the method and its effect.',
      'Link to the play’s overall message.',
    ],
    quizKey: 'theme-ambition',
  },
};

export function mockTheme(themeKey: string): Theme | null {
  if (themeKey === AMBITION.key) return AMBITION;
  const summary = mockThemeSummaries.find((t) => t.key === themeKey);
  if (!summary) return null;
  return {
    ...summary,
    tagline: 'This theme study arrives with the AI import. Ambition shows the finished layout.',
    overview: { whatIs: 'The study for this theme arrives with the AI import.', imageUrl: '', bigIdeas: [], bigQuestion: '' },
    tracker: { intro: '', stages: [] },
    evidence: { quotes: [], characters: [], charactersNote: '', relatedThemes: [], context: '' },
    keyScenes: [],
    exam: {
      board: '',
      question: '',
      marks: 0,
      extractSceneKey: null,
      stronger: null,
      modelParagraph: '',
      takeaways: [],
      quizKey: null,
    },
  };
}

export const mockAmbitionQuiz: Quiz = {
  key: 'theme-ambition',
  kind: 'check',
  title: 'Quick Check: Ambition',
  questions: [
    {
      id: 't1',
      tag: 'Recall',
      prompt: 'What first introduces the possibility of Macbeth becoming king?',
      options: [
        { id: 'a', label: 'Macbeth’s bravery in battle' },
        { id: 'b', label: 'Duncan’s trust' },
        { id: 'c', label: 'The witches’ prophecy' },
        { id: 'd', label: 'Lady Macbeth’s plan' },
      ],
      answerId: 'c',
      explanation: 'The witches greet Macbeth as the future king, which awakens his ambition.',
    },
    {
      id: 't2',
      tag: 'Understanding',
      prompt: 'How does Macbeth’s ambition change after he becomes king?',
      options: [
        { id: 'a', label: 'It disappears' },
        { id: 'b', label: 'It turns to fear and insecurity' },
        { id: 'c', label: 'It becomes more honourable' },
        { id: 'd', label: 'It focuses on Scotland’s safety' },
      ],
      answerId: 'b',
      explanation: '“To be thus is nothing, but to be safely thus”: winning the crown is not enough, he must keep it.',
    },
    {
      id: 't3',
      tag: 'Analysis',
      prompt: 'Which word suggests Macbeth’s ambition is reckless and out of control?',
      options: [
        { id: 'a', label: '“spur”' },
        { id: 'b', label: '“intent”' },
        { id: 'c', label: '“vaulting”' },
        { id: 'd', label: '“sides”' },
      ],
      answerId: 'c',
      explanation: '“Vaulting” ambition leaps too high and falls, like a rider who jumps and lands on the other side.',
      takeaway: 'Zoom in on single words to show the method.',
    },
    {
      id: 't4',
      tag: 'Understanding',
      prompt: 'Why does Macbeth want the stars to hide their fires?',
      options: [
        { id: 'a', label: 'He is afraid of the dark' },
        { id: 'b', label: 'He wants to hide his dark desires' },
        { id: 'c', label: 'He is planning to escape' },
        { id: 'd', label: 'He wants to sleep' },
      ],
      answerId: 'b',
      explanation: 'He knows his ambition is shameful, so he wants it hidden from light and from others.',
    },
    {
      id: 't5',
      tag: 'Interpretation',
      prompt: 'Which interpretation is best supported by the play?',
      options: [
        { id: 'a', label: 'Ambition is a positive, heroic quality' },
        { id: 'b', label: 'Ambition is the main cause of Macbeth’s downfall' },
        { id: 'c', label: 'The witches are solely to blame' },
        { id: 'd', label: 'Macbeth is forced to act against his will' },
      ],
      answerId: 'b',
      explanation: 'Macbeth chooses to act on his ambition, and it leads him to murder, tyranny and death.',
      takeaway: 'Exam answers score highly when they weigh up choice against fate.',
    },
  ],
};
