import type { Character, CharacterSummary, Quiz } from '../types';

/**
 * Macbeth's character study as the #923 contract will return it; the other characters are short
 * stand-ins until the AI import (#924) fills them. Images are empty: admins add them by hand.
 */

export const mockCharacterSummaries: CharacterSummary[] = [
  { key: 'macbeth', name: 'Macbeth', role: 'The Tragic Hero', imageUrl: '' },
  { key: 'lady-macbeth', name: 'Lady Macbeth', role: 'The Driving Force', imageUrl: '' },
  { key: 'banquo', name: 'Banquo', role: 'The Loyal Friend', imageUrl: '' },
  { key: 'macduff', name: 'Macduff', role: 'The Avenger', imageUrl: '' },
  { key: 'the-witches', name: 'The Witches', role: 'The Tempters', imageUrl: '' },
];

const MACBETH: Character = {
  key: 'macbeth',
  name: 'Macbeth',
  role: 'The Tragic Hero',
  imageUrl: '',
  tagline: 'From respected warrior to ruthless tyrant.',
  overview: {
    whoIs:
      'Macbeth begins as a brave and respected Scottish soldier. After three witches predict he will become king, he is consumed by ambition. Encouraged by Lady Macbeth, he murders King Duncan and takes the throne. However, guilt, fear and paranoia gradually transform him into a violent tyrant. By the end of the play, Macbeth has lost his power, relationships and sense of purpose.',
    fiveWords: ['Brave', 'Ambitious', 'Guilty', 'Paranoid', 'Ruthless'],
    biggestConflict: 'Macbeth understands that murder is wrong, yet he chooses to pursue the crown.',
    keyPoints: [
      { title: 'His Ambition', text: 'Macbeth wants to become king after hearing the witches’ prophecy.', imageUrl: '' },
      { title: 'His Choices', text: 'He decides to commit murder despite understanding the consequences.', imageUrl: '' },
      { title: 'His Downfall', text: 'His pursuit of power leads to guilt, paranoia, isolation and death.', imageUrl: '' },
    ],
  },
  journey: {
    intro: 'Follow Macbeth’s transformation across the five acts, from a respected warrior to a defeated tyrant.',
    stages: [
      {
        actKey: 'act-1',
        label: 'Act 1',
        title: 'The Noble Warrior',
        summary: 'Respected and loyal, but his ambition is awakened by the witches’ prophecy.',
        imageUrl: '',
        whatHappens: 'Macbeth is praised for his bravery, then the witches predict he will be king.',
        whatItReveals: 'A hidden ambition was already there; the prophecy only wakes it.',
        quote: { text: 'Stars, hide your fires; Let not light see my black and deep desires.', ref: 'Act 1, Scene 4' },
        whyItMatters: 'It shows Macbeth is not simply evil: he knows his desires are wrong.',
      },
      {
        actKey: 'act-2',
        label: 'Act 2',
        title: 'The Murderer',
        summary: 'Murders Duncan and immediately experiences deep guilt.',
        imageUrl: '',
        whatHappens: 'Macbeth kills Duncan in his sleep and is horrified by what he has done.',
        whatItReveals: 'His conscience is still alive, even as he commits the crime.',
        quote: { text: 'Will all great Neptune’s ocean wash this blood Clean from my hand?', ref: 'Act 2, Scene 2' },
        whyItMatters: 'Guilt becomes the price of ambition and drives the rest of the play.',
      },
      {
        actKey: 'act-3',
        label: 'Act 3',
        title: 'The Paranoid King',
        summary: 'Becomes increasingly suspicious and orders Banquo’s murder.',
        imageUrl: '',
        whatHappens:
          'Macbeth is now king, but he fears losing his position. He arranges Banquo’s murder and becomes increasingly suspicious of those around him.',
        whatItReveals: 'Macbeth’s ambition has developed into paranoia. Becoming king has not made him feel secure.',
        quote: { text: 'To be thus is nothing, but to be safely thus.', ref: 'Act 3, Scene 1' },
        whyItMatters: 'It shows how power creates fear and insecurity, driving Macbeth to commit further violence.',
      },
      {
        actKey: 'act-4',
        label: 'Act 4',
        title: 'The Tyrant',
        summary: 'Relies on violence to keep power and orders the attack on Macduff’s family.',
        imageUrl: '',
        whatHappens: 'Macbeth visits the witches again, then has Macduff’s wife and children killed.',
        whatItReveals: 'He now kills without hesitation or guilt; he has become a tyrant.',
        quote: { text: 'From this moment The very firstlings of my heart shall be The firstlings of my hand.', ref: 'Act 4, Scene 1' },
        whyItMatters: 'The murder of innocents turns Scotland and the audience fully against him.',
      },
      {
        actKey: 'act-5',
        label: 'Act 5',
        title: 'The Fallen King',
        summary: 'Faces isolation, despair and is ultimately killed in battle.',
        imageUrl: '',
        whatHappens: 'Lady Macbeth dies, his army deserts him, and Macduff kills him.',
        whatItReveals: 'Ambition has left him with nothing: life feels meaningless.',
        quote: { text: 'Tomorrow, and tomorrow, and tomorrow', ref: 'Act 5, Scene 5' },
        whyItMatters: 'His death completes the tragedy and restores order to Scotland.',
      },
    ],
    bigPicture: ['Ambition', 'Murder', 'Fear', 'Tyranny', 'Downfall'],
  },
  quotes: [
    {
      text: 'Stars, hide your fires; Let not light see my black and deep desires.',
      sceneKey: '1-4',
      sceneLabel: 'Act 1, Scene 4',
      meaning: 'Macbeth wants to conceal his dangerous ambitions.',
      reveals: 'He already has a strong desire for power and knows it is morally wrong.',
      tags: ['Ambition', 'Appearance'],
      imageUrl: '',
    },
    {
      text: 'I have no spur To prick the sides of my intent, but only Vaulting ambition',
      sceneKey: '1-7',
      sceneLabel: 'Act 1, Scene 7',
      meaning: 'He has no good reason for murder, only ambition.',
      reveals: 'Macbeth recognises his ambition is reckless and may lead to his downfall.',
      tags: ['Ambition', 'Tragedy'],
      imageUrl: '',
    },
    {
      text: 'Will all great Neptune’s ocean wash this blood Clean from my hand?',
      sceneKey: '2-2',
      sceneLabel: 'Act 2, Scene 2',
      meaning: 'Macbeth feels overwhelmed by guilt after Duncan’s murder.',
      reveals: 'He cannot escape the moral consequences of his actions.',
      tags: ['Guilt', 'Conscience'],
      imageUrl: '',
    },
    {
      text: 'To be thus is nothing, But to be safely thus.',
      sceneKey: '3-1',
      sceneLabel: 'Act 3, Scene 1',
      meaning: 'Being king is not enough; he must also keep his power.',
      reveals: 'He has become paranoid and constantly fears losing control.',
      tags: ['Power', 'Paranoia'],
      imageUrl: '',
    },
    {
      text: 'Tomorrow, and tomorrow, and tomorrow',
      sceneKey: '5-5',
      sceneLabel: 'Act 5, Scene 5',
      meaning: 'Life is described as a meaningless and repetitive cycle.',
      reveals: 'Macbeth is now hopeless, isolated and accepts his inevitable downfall.',
      tags: ['Despair', 'The Human Condition'],
      imageUrl: '',
    },
  ],
  relationships: [
    {
      key: 'lady-macbeth',
      withName: 'Lady Macbeth',
      imageUrl: '',
      beginning: 'A close and ambitious partnership, united by the desire for power.',
      turningPoint: 'After Duncan’s murder, their relationship begins to change.',
      ending: 'They become increasingly distant, with Lady Macbeth’s guilt overwhelming her.',
      quote: { text: 'Look like th’ innocent flower, But be the serpent under’t.', ref: 'Act 1, Scene 5' },
    },
    {
      key: 'banquo',
      withName: 'Banquo',
      imageUrl: '',
      beginning: 'Trusted friends and fellow soldiers who hear the prophecy together.',
      turningPoint: 'Banquo suspects Macbeth, and his sons are promised the crown.',
      ending: 'Macbeth has his friend murdered, and Banquo’s ghost haunts him.',
      quote: { text: 'Thou hast it now: King, Cawdor, Glamis, all, As the weird women promised', ref: 'Act 3, Scene 1' },
    },
    {
      key: 'duncan',
      withName: 'King Duncan',
      imageUrl: '',
      beginning: 'Duncan rewards Macbeth as a loyal hero.',
      turningPoint: 'Duncan names Malcolm as heir, blocking Macbeth’s path.',
      ending: 'Macbeth kills the king who trusted him while he sleeps.',
      quote: { text: 'O valiant cousin! worthy gentleman!', ref: 'Act 1, Scene 2' },
    },
    {
      key: 'macduff',
      withName: 'Macduff',
      imageUrl: '',
      beginning: 'Fellow thane, loyal to Duncan.',
      turningPoint: 'Macduff refuses to attend Macbeth’s coronation and flees to England.',
      ending: 'After his family is murdered, Macduff kills Macbeth in battle.',
      quote: { text: 'Turn, hell-hound, turn!', ref: 'Act 5, Scene 8' },
    },
  ],
  themes: [
    { themeKey: 'ambition', title: 'Ambition', text: 'Drives Macbeth to seek the crown at any cost.' },
    { themeKey: 'guilt', title: 'Guilt', text: 'Haunts Macbeth after Duncan’s murder.' },
    { themeKey: 'power', title: 'Power', text: 'Brings fear and insecurity, not peace.' },
    { themeKey: 'fate-and-free-will', title: 'Fate vs Free Will', text: 'The witches spark his ambition, but Macbeth makes his own choices.' },
    {
      themeKey: 'appearance-and-reality',
      title: 'Appearance vs Reality',
      text: 'Macbeth hides his true intentions behind a loyal and noble facade.',
    },
  ],
  analysis: {
    insights: [
      {
        title: 'Macbeth Knows Right From Wrong',
        bigIdea:
          'Macbeth is not simply unaware of the consequences; he recognises the murder is morally wrong, but still chooses to act.',
        evidence: 'I have no spur to prick the sides of my intent, but only vaulting ambition…',
        method: 'Extended metaphor: presents ambition as a powerful, driving force.',
        deeperMeaning: 'His tragedy is more powerful because he acts despite knowing the danger.',
        imageUrl: '',
      },
      {
        title: 'Power Creates Fear',
        bigIdea: 'Becoming king does not bring security; instead, it makes Macbeth increasingly fearful and paranoid.',
        evidence: 'To be thus is nothing, but to be safely thus.',
        method: 'Contrast: highlights the gap between having power and feeling safe.',
        deeperMeaning: 'Shakespeare suggests that power gained through violence is unstable and self-destructive.',
        imageUrl: '',
      },
      {
        title: 'Macbeth Loses His Sense of Purpose',
        bigIdea: 'By the end, Macbeth is isolated, exhausted and sees life as meaningless.',
        evidence: 'Tomorrow, and tomorrow, and tomorrow…',
        method: 'Repetition: creates a slow, relentless rhythm, reflecting his despair.',
        deeperMeaning: 'His pursuit of power has stripped away his humanity, leaving him with no real sense of fulfilment.',
        imageUrl: '',
      },
    ],
    stronger: {
      basic: 'Macbeth is ambitious and becomes evil.',
      stronger:
        'Shakespeare presents Macbeth as a character whose ambition gradually overwhelms his moral judgement, transforming a respected warrior into a paranoid tyrant.',
      why: ['More specific and developed', 'Shows a clear transformation', 'Uses precise vocabulary (“overwhelms”) that shows deeper understanding'],
    },
  },
  exam: {
    board: 'AQA Style',
    question: 'Starting with this extract, explore how Shakespeare presents Macbeth’s ambition.',
    marks: 30,
    steps: [
      { title: 'Make a Point', text: 'What is Shakespeare showing about Macbeth?' },
      { title: 'Choose Evidence', text: 'Select a relevant quotation from the play.' },
      { title: 'Explain the Method', text: 'How do Shakespeare’s language, structure or dramatic methods show this?' },
    ],
    modelParagraph:
      'Shakespeare presents Macbeth as dangerously ambitious, a desire that quickly overwhelms his moral judgement. In Act 1, Macbeth admits, “I have no spur to prick the sides of my intent, but only vaulting ambition.” The metaphor of a horse being driven beyond control suggests that his ambition is an unnatural and powerful force, pushing him towards murder and his eventual downfall.',
    modelGrade: 'Grade 8–9 Example',
    quizKey: 'character-macbeth',
  },
};

export function mockCharacter(characterKey: string): Character | null {
  if (characterKey === MACBETH.key) return MACBETH;
  const summary = mockCharacterSummaries.find((c) => c.key === characterKey);
  if (!summary) return null;
  return {
    ...summary,
    tagline: 'This character study arrives with the AI import. Macbeth shows the finished layout.',
    overview: { whoIs: 'The study for this character arrives with the AI import.', fiveWords: [], biggestConflict: '', keyPoints: [] },
    journey: { intro: '', stages: [], bigPicture: [] },
    quotes: [],
    relationships: [],
    themes: [],
    analysis: { insights: [], stronger: null },
    exam: { board: '', question: '', marks: 0, steps: [], modelParagraph: '', modelGrade: '', quizKey: null },
  };
}

export const mockMacbethQuiz: Quiz = {
  key: 'character-macbeth',
  kind: 'check',
  title: 'Quick Check: Macbeth',
  questions: [
    {
      id: 'c1',
      tag: 'Recall',
      prompt: 'How is Macbeth presented at the beginning of the play?',
      options: [
        { id: 'a', label: 'As a cowardly soldier' },
        { id: 'b', label: 'As a brave and respected warrior' },
        { id: 'c', label: 'As a cruel king' },
        { id: 'd', label: 'As a traitor to Scotland' },
      ],
      answerId: 'b',
      explanation: 'The Captain and Duncan praise “brave Macbeth” for his courage in battle.',
      takeaway: 'Starting high makes his fall more tragic.',
    },
    {
      id: 'c2',
      tag: 'Understanding',
      prompt: 'Why does Macbeth consider murdering Duncan?',
      options: [
        { id: 'a', label: 'Duncan insulted him' },
        { id: 'b', label: 'Banquo told him to' },
        { id: 'c', label: 'The witches’ prophecy awakens his ambition' },
        { id: 'd', label: 'Duncan planned to banish him' },
      ],
      answerId: 'c',
      explanation: 'Once part of the prophecy comes true, Macbeth begins imagining how he could become king.',
    },
    {
      id: 'c3',
      tag: 'Analysis',
      prompt: 'Which quotation reveals Macbeth’s guilt after the murder?',
      options: [
        { id: 'a', label: '“Will all great Neptune’s ocean wash this blood clean from my hand?”' },
        { id: 'b', label: '“To be thus is nothing, but to be safely thus.”' },
        { id: 'c', label: '“Stars, hide your fires.”' },
        { id: 'd', label: '“Turn, hell-hound, turn!”' },
      ],
      answerId: 'a',
      explanation: 'The hyperbole shows he feels no amount of water could wash away his guilt.',
      takeaway: 'Blood imagery tracks guilt through the play.',
    },
    {
      id: 'c4',
      tag: 'Understanding',
      prompt: 'How does Banquo contrast with Macbeth?',
      options: [
        { id: 'a', label: 'Banquo acts on the prophecy straight away' },
        { id: 'b', label: 'Banquo hears the prophecy but does not act on it' },
        { id: 'c', label: 'Banquo wants to be king more than Macbeth' },
        { id: 'd', label: 'Banquo never meets the witches' },
      ],
      answerId: 'b',
      explanation: 'Banquo is also tempted, but he resists, showing Macbeth chose his own path.',
    },
    {
      id: 'c5',
      tag: 'Analysis',
      prompt: 'How does Macbeth change throughout the play?',
      options: [
        { id: 'a', label: 'He grows braver and more loyal' },
        { id: 'b', label: 'He stays the same throughout' },
        { id: 'c', label: 'He moves from respected warrior to paranoid, despairing tyrant' },
        { id: 'd', label: 'He becomes a wise and fair king' },
      ],
      answerId: 'c',
      explanation: 'Ambition leads to murder, then fear, tyranny and finally despair and death.',
      takeaway: 'Track the change act by act in the Journey tab.',
    },
  ],
};
