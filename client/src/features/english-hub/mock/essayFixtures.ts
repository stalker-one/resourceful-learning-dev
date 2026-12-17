import type { EssayPlan, EssaySummary, Quiz } from '../types';

/** Essay Studio questions, from the Essay Plans references (#926). Only Ambition has a full plan in the mock. */
export const mockEssaySummaries: EssaySummary[] = [
  { key: 'ambition', title: 'Macbeth’s Ambition', question: 'How does Shakespeare present Macbeth’s ambition?', imageUrl: '', category: 'characters', tags: ['Ambition', 'Macbeth'] },
  { key: 'lady-macbeth', title: 'Lady Macbeth’s Power', question: 'How does Shakespeare present Lady Macbeth’s power and influence?', imageUrl: '', category: 'characters', tags: ['Lady Macbeth', 'Power'] },
  { key: 'guilt', title: 'Guilt', question: 'How does Shakespeare present the theme of guilt in Macbeth?', imageUrl: '', category: 'themes', tags: ['Guilt', 'Mental State'] },
  { key: 'supernatural', title: 'The Supernatural', question: 'How does Shakespeare present the supernatural in Macbeth?', imageUrl: '', category: 'themes', tags: ['Supernatural', 'Fate'] },
  { key: 'kingship', title: 'Kingship', question: 'How does Shakespeare present kingship in Macbeth?', imageUrl: '', category: 'themes', tags: ['Kingship', 'Order'] },
  { key: 'violence', title: 'Violence', question: 'How does Shakespeare present violence in Macbeth?', imageUrl: '', category: 'themes', tags: ['Violence', 'Power'] },
  { key: 'appearance', title: 'Appearance vs Reality', question: 'How does Shakespeare explore appearance and reality in Macbeth?', imageUrl: '', category: 'methods', tags: ['Appearance', 'Deception'] },
  { key: 'tragic-hero', title: 'Macbeth as a Tragic Hero', question: 'How does Shakespeare present Macbeth as a tragic hero?', imageUrl: '', category: 'characters', tags: ['Tragic Hero', 'Fate'] },
];

export const mockAmbitionEssay: EssayPlan = {
  key: 'ambition',
  title: 'Macbeth’s Ambition',
  imageUrl: '',
  board: 'AQA-Style Question',
  question: 'Starting with this extract, explore how Shakespeare presents Macbeth’s ambition.',
  extractSceneKey: '1-7',
  understand: {
    breakdown: [
      { label: 'Starting with this extract', text: 'Analyse key details from the passage you are given.' },
      { label: 'How Shakespeare presents', text: 'Focus on Shakespeare’s methods: language, structure and dramatic techniques.' },
      { label: 'Macbeth’s ambition', text: 'Discuss how Macbeth’s desire for power is shown and develops across the play.' },
    ],
    arguments: [
      { level: 'Basic', text: 'Macbeth is ambitious and wants to become king.', recommended: false },
      { level: 'Developed', text: 'Shakespeare presents Macbeth’s ambition as a driving force that leads him to violence and guilt.', recommended: false },
      {
        level: 'Thoughtful',
        text: 'Shakespeare presents Macbeth’s ambition as a destructive force because he recognises its danger yet chooses to pursue power.',
        recommended: true,
      },
    ],
    takeaway:
      'The question wants you to explore how Shakespeare shows Macbeth’s ambition, using the extract and the play as a whole.',
    tips: [
      'Make a clear, focused argument.',
      'Use key quotations to support your ideas.',
      'Analyse Shakespeare’s methods (AO2).',
      'Link to the whole play, not just the extract.',
      'Add relevant context where it strengthens your point (AO3).',
    ],
    aoFocus: [
      { code: 'AO1', text: 'A clear, developed response with relevant evidence.' },
      { code: 'AO2', text: 'Analysis of Shakespeare’s methods (e.g. language, structure, form).' },
      { code: 'AO3', text: 'Relevant context (e.g. kingship, Jacobean beliefs, the Divine Right of Kings).' },
    ],
  },
  thesis:
    'Shakespeare presents Macbeth’s ambition as a dangerous force that gradually overwhelms his morality, drives him to violence and ultimately leads to his downfall.',
  introduction:
    'Introduce the play, answer the question directly and set out your argument: ambition begins as a temptation Macbeth recognises as dangerous, grows into violence, and finally destroys him.',
  paragraphs: [
    {
      key: 'p1',
      title: 'The Temptation',
      point: 'Macbeth’s ambition is first revealed as a dangerous desire for power.',
      evidence: 'Vaulting ambition, which o’erleaps itself',
      evidenceRef: 'Act 1, Scene 7',
      analysis: 'The metaphor suggests his ambition will make him overreach and fall.',
    },
    {
      key: 'p2',
      title: 'The Consequences',
      point: 'Ambition leads Macbeth to murder and creates growing fear and insecurity.',
      evidence: 'To be thus is nothing, but to be safely thus',
      evidenceRef: 'Act 3, Scene 1',
      analysis: 'The contrast shows his ambition is never satisfied, driving further violence.',
    },
    {
      key: 'p3',
      title: 'The Downfall',
      point: 'Macbeth’s unchecked ambition ultimately destroys him.',
      evidence: 'Life’s but a walking shadow',
      evidenceRef: 'Act 5, Scene 5',
      analysis: 'The metaphor shows his disillusionment and the emptiness of his ambition.',
    },
  ],
  conclusion:
    'Reaffirm the argument, summarise the key ideas and consider what Shakespeare suggests about the dangers of excessive ambition.',
  paragraph: {
    steps: [
      { title: 'Make Your Point', text: 'A clear idea that answers the question.' },
      { title: 'Choose Evidence', text: 'A relevant quotation that supports your idea.' },
      { title: 'Analyse the Methods', text: 'Explore Shakespeare’s language, structure or form.' },
      { title: 'Explain the Significance', text: 'Link it to Macbeth, the theme and the wider play.' },
    ],
    versions: [
      {
        level: 'Basic',
        grade: 'Grade 3–4',
        text: 'Macbeth is very ambitious. He says “vaulting ambition” which shows he wants to be king a lot.',
        why: ['Makes a point about ambition.', 'Uses a quotation.'],
      },
      {
        level: 'Better',
        grade: 'Grade 5–6',
        text: 'Shakespeare shows Macbeth’s ambition is dangerous when he calls it “vaulting ambition”. The word “vaulting” suggests jumping too high, so his ambition could make him fall.',
        why: ['Clear point linked to the question.', 'Zooms in on a key word.', 'Explains the effect.'],
      },
      {
        level: 'Stronger',
        grade: 'Grade 7–9',
        text: 'Shakespeare presents Macbeth’s ambition as a dangerous force through the metaphor “vaulting ambition”, which suggests an overreaching desire for power. The verb “vaulting” conveys a loss of control and the risk of a fall, foreshadowing Macbeth’s eventual downfall. This shows that Macbeth is aware of the danger, which makes his decision to pursue the crown more tragic.',
        why: [
          'Clear, focused argument.',
          'Analyses a key method (metaphor).',
          'Links to Macbeth’s decisions.',
          'Shows a deeper, tragic interpretation.',
        ],
      },
    ],
    breakdown: {
      point: 'Presents a clear argument about ambition.',
      evidence: '“vaulting ambition” (Act 1, Scene 7).',
      analysis: 'The metaphor shows overreaching and loss of control.',
      significance: 'Highlights Macbeth’s awareness, making his downfall more tragic.',
    },
    keyTerms: [
      { term: 'Foreshadowing', meaning: 'A hint of what will happen later in the play.' },
      { term: 'Tragic hero', meaning: 'A character who is partly responsible for their own downfall.' },
      { term: 'Metaphor', meaning: 'Describing something as if it were something else.' },
    ],
    tryIt: { point: 'Macbeth knows his ambition is dangerous.', quotation: 'vaulting ambition' },
  },
  glance: {
    structure: 'Introduction + 3 Paragraphs + Conclusion',
    focus: 'Macbeth’s ambition',
    quotations: '3 (plus alternatives)',
    aoFocus: 'AO1 + AO2 + AO3',
    examBoard: 'AQA (Shakespeare)',
  },
  extras: {
    alternativeQuotations: [
      { quote: 'Stars, hide your fires', ref: 'Act 1, Scene 4', use: 'Ambition hidden behind loyalty.' },
      { quote: 'I am in blood stepped in so far', ref: 'Act 3, Scene 4', use: 'Ambition has trapped him in violence.' },
    ],
    differentArgument:
      'You could argue that Lady Macbeth, not Macbeth, is the driving force of ambition, and that Macbeth’s ambition only takes control after Duncan’s murder.',
    modelAnswer:
      'From the start, Shakespeare presents Macbeth’s ambition as a force he understands yet cannot resist. In the extract, the metaphor of “vaulting ambition” suggests a rider leaping too high, foreshadowing his fall… (The full annotated model answer is added by the content team.)',
  },
  quizKey: 'essay-ambition',
};

export const mockEssayQuiz: Quiz = {
  key: 'essay-ambition',
  kind: 'check',
  title: 'Essay Skills Quiz: Macbeth',
  questions: [
    {
      id: 'es1',
      tag: 'Essay Skills',
      prompt: 'What is the main purpose of an introduction in a Macbeth essay?',
      options: [
        { id: 'a', label: 'To retell the plot in detail.' },
        { id: 'b', label: 'To set out a clear argument that answers the question.' },
        { id: 'c', label: 'To analyse a key quotation.' },
        { id: 'd', label: 'To include as many contextual facts as possible.' },
      ],
      answerId: 'b',
      explanation: 'An introduction should answer the question directly and set out your argument.',
    },
    {
      id: 'es2',
      tag: 'Essay Skills',
      prompt: 'Which answer gives the strongest analysis of “vaulting ambition”?',
      options: [
        { id: 'a', label: 'Macbeth is ambitious because he wants to become king.' },
        { id: 'b', label: 'Shakespeare uses a metaphor to show ambition.' },
        { id: 'c', label: 'Macbeth’s ambition makes him act without thinking.' },
        { id: 'd', label: 'The riding metaphor suggests Macbeth recognises ambition could make him overreach and fall.' },
      ],
      answerId: 'd',
      explanation: 'Strong analysis names the method, explains what it suggests and links it to the argument.',
    },
    {
      id: 'es3',
      tag: 'Essay Skills',
      prompt: 'Where should context go in your essay?',
      options: [
        { id: 'a', label: 'In a separate paragraph at the end.' },
        { id: 'b', label: 'Woven into your analysis where it strengthens a point.' },
        { id: 'c', label: 'Only in the introduction.' },
        { id: 'd', label: 'Context is not needed.' },
      ],
      answerId: 'b',
      explanation: 'AO3 marks reward context that is linked to the play, not bolted on.',
    },
  ],
};
