import type { Extract, ExtractSummary, Quiz } from '../types';

/** Extract Walkthrough mock (#926). The dagger soliloquy is complete; the others list only. */
export const mockExtractSummaries: ExtractSummary[] = [
  {
    key: 'dagger',
    title: 'The Dagger Soliloquy',
    ref: 'Act 2, Scene 1',
    question: 'Starting with this extract, explore how Shakespeare presents Macbeth’s state of mind.',
    imageUrl: '',
    focus: ['Soliloquy', 'Supernatural', 'Guilt'],
  },
  {
    key: 'spirits',
    title: 'Lady Macbeth Calls the Spirits',
    ref: 'Act 1, Scene 5',
    question: 'Starting with this extract, explore how Shakespeare presents Lady Macbeth as a powerful woman.',
    imageUrl: '',
    focus: ['Gender', 'Power', 'Imagery'],
  },
  {
    key: 'sleepwalking',
    title: 'The Sleepwalking Scene',
    ref: 'Act 5, Scene 1',
    question: 'Starting with this extract, explore how Shakespeare presents guilt.',
    imageUrl: '',
    focus: ['Guilt', 'Prose', 'Downfall'],
  },
];

export const mockDaggerExtract: Extract = {
  key: 'dagger',
  title: 'The Dagger Soliloquy',
  ref: 'Act 2, Scene 1',
  question: 'Starting with this extract, explore how Shakespeare presents Macbeth’s state of mind.',
  imageUrl: '',
  sceneKey: '2-1',
  setting:
    'It is night. Macbeth is alone, waiting for Lady Macbeth’s signal to go and murder King Duncan, who is asleep in their castle.',
  lines: [
    { speaker: 'Macbeth', text: 'Is this a dagger which I see before me,' },
    { speaker: 'Macbeth', text: 'The handle toward my hand? Come, let me clutch thee.' },
    { speaker: 'Macbeth', text: 'I have thee not, and yet I see thee still.' },
    { speaker: 'Macbeth', text: 'Art thou not, fatal vision, sensible' },
    { speaker: 'Macbeth', text: 'To feeling as to sight? or art thou but' },
    { speaker: 'Macbeth', text: 'A dagger of the mind, a false creation,' },
    { speaker: 'Macbeth', text: 'Proceeding from the heat-oppressed brain?' },
    { speaker: 'Macbeth', text: 'Now o’er the one half-world' },
    { speaker: 'Macbeth', text: 'Nature seems dead, and wicked dreams abuse' },
    { speaker: 'Macbeth', text: 'The curtained sleep; witchcraft celebrates' },
    { speaker: 'Macbeth', text: 'I go, and it is done. The bell invites me.' },
    { speaker: 'Macbeth', text: 'Hear it not, Duncan, for it is a knell' },
    { speaker: 'Macbeth', text: 'That summons thee to heaven or to hell.' },
  ],
  annotations: [
    {
      id: 'a1',
      phrase: 'Is this a dagger which I see before me',
      kind: 'structure',
      label: 'Opening rhetorical question',
      note: 'The soliloquy opens with a question, so we hear Macbeth’s uncertainty about what is real before he has done anything.',
    },
    {
      id: 'a2',
      phrase: 'Come, let me clutch thee',
      kind: 'character',
      label: 'Drawn towards murder',
      note: 'The imperative “come” and the desperate verb “clutch” suggest part of Macbeth wants to grab the weapon, even as he fears it.',
    },
    {
      id: 'a3',
      phrase: 'fatal vision',
      kind: 'language',
      label: '“Fatal vision”',
      note: '“Fatal” means both deadly and fated, hinting that the murder may feel destined while still being Macbeth’s choice.',
    },
    {
      id: 'a4',
      phrase: 'A dagger of the mind, a false creation',
      kind: 'language',
      label: 'Imagination and guilt',
      note: 'Macbeth admits the dagger might come from his own mind, showing guilt and fear are already twisting his thoughts.',
    },
    {
      id: 'a5',
      phrase: 'heat-oppressed brain',
      kind: 'character',
      label: 'A feverish mind',
      note: 'The compound adjective presents his mind as overheated and under pressure, a sign of psychological breakdown.',
    },
    {
      id: 'a6',
      phrase: 'witchcraft celebrates',
      kind: 'context',
      label: 'Witchcraft',
      note: 'For a Jacobean audience who feared witchcraft, this links the murder directly to evil forces at work in the night.',
    },
    {
      id: 'a7',
      phrase: 'The bell invites me',
      kind: 'structure',
      label: 'A turning point',
      note: 'The bell signals the moment of decision; the short sentences show Macbeth has stopped questioning and will act.',
    },
    {
      id: 'a8',
      phrase: 'to heaven or to hell',
      kind: 'language',
      label: 'Rhyming couplet',
      note: 'The scene ends on a rhyming couplet, a sense of finality that seals Duncan’s fate and Macbeth’s damnation.',
    },
  ],
  walkthrough: [
    {
      title: 'Read the Question',
      text: 'Underline the focus: Macbeth’s state of mind. Everything you write should come back to it.',
      points: ['Key words: “state of mind”', 'Start with the extract, then the whole play'],
    },
    {
      title: 'Spot the Big Idea',
      text: 'Macbeth is torn between fear and desire. His mind is creating the very weapon he plans to use.',
      points: ['Uncertainty', 'Guilt before the crime'],
    },
    {
      title: 'Zoom In on Methods',
      text: 'Pick two or three precise details: the rhetorical question, “fatal vision”, the rhyming couplet.',
      points: ['Language (AO2)', 'Structure (AO2)'],
    },
    {
      title: 'Link Out',
      text: 'Connect to the banquet ghost and Lady Macbeth’s sleepwalking, where guilt again produces visions.',
      points: ['Whole play (AO1)', 'Context of witchcraft (AO3)'],
    },
  ],
  wholePlay: [
    { title: 'Banquo’s Ghost (Act 3, Scene 4)', text: 'Another vision only Macbeth can see, showing guilt has taken over his mind.' },
    { title: 'Sleepwalking (Act 5, Scene 1)', text: 'Lady Macbeth sees blood that is not there: guilt creates visions for both of them.' },
    { title: '“Tomorrow, and tomorrow” (Act 5, Scene 5)', text: 'By the end, Macbeth’s mind is no longer feverish but empty.' },
  ],
  modelParagraph:
    'Shakespeare presents Macbeth’s state of mind as fractured by guilt before he has even committed the murder. The rhetorical question “Is this a dagger which I see before me” reveals his uncertainty about what is real, while the phrase “a dagger of the mind” suggests his own imagination is producing the weapon. The compound adjective “heat-oppressed” presents his brain as feverish and overwhelmed, foreshadowing the hallucinations that will haunt him later, such as Banquo’s ghost.',
  quizKey: 'extract-dagger',
};

export const mockExtractQuiz: Quiz = {
  key: 'extract-dagger',
  kind: 'check',
  title: 'Quick Check: The Dagger Soliloquy',
  questions: [
    {
      id: 'x1',
      tag: 'Language',
      prompt: 'What does “a dagger of the mind” suggest?',
      options: [
        { id: 'a', label: 'The dagger is definitely real' },
        { id: 'b', label: 'Macbeth’s imagination may be creating it' },
        { id: 'c', label: 'Lady Macbeth left the dagger there' },
        { id: 'd', label: 'Macbeth is dreaming' },
      ],
      answerId: 'b',
      explanation: 'Macbeth admits the dagger might be a product of his troubled mind.',
    },
    {
      id: 'x2',
      tag: 'Structure',
      prompt: 'Why does the soliloquy end with a rhyming couplet?',
      options: [
        { id: 'a', label: 'To make the scene funny' },
        { id: 'b', label: 'To create a sense of finality as Macbeth goes to kill Duncan' },
        { id: 'c', label: 'Because all of Macbeth’s lines rhyme' },
        { id: 'd', label: 'To introduce the witches' },
      ],
      answerId: 'b',
      explanation: 'The couplet seals the decision: the murder is now going to happen.',
    },
    {
      id: 'x3',
      tag: 'Context',
      prompt: 'Why would “witchcraft celebrates” worry a Jacobean audience?',
      options: [
        { id: 'a', label: 'Witchcraft was illegal to perform on stage' },
        { id: 'b', label: 'They feared witches as real agents of evil' },
        { id: 'c', label: 'King James banned plays about witches' },
        { id: 'd', label: 'It was a joke about the theatre' },
      ],
      answerId: 'b',
      explanation: 'Witchcraft was widely feared, and James I wrote Daemonologie about it.',
    },
  ],
};
