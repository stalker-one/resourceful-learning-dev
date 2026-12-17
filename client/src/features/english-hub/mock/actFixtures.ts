import type { Act, ActSummary, Quiz } from '../types';

/**
 * Macbeth Act by Act + Act 1 quick check, as the #923 contract will return them. Act 1 is complete;
 * Acts 2–5 are short stand-ins until the AI import (#924) and quiz generation (#927) fill them.
 * Images are left empty: admins add them by hand, and the page draws a placeholder until then.
 */

export const mockActSummaries: ActSummary[] = [
  { key: 'act-1', label: 'Act 1', title: 'Temptation' },
  { key: 'act-2', label: 'Act 2', title: 'Murder' },
  { key: 'act-3', label: 'Act 3', title: 'Paranoia' },
  { key: 'act-4', label: 'Act 4', title: 'Tyranny' },
  { key: 'act-5', label: 'Act 5', title: 'Downfall' },
];

const ACT_1: Act = {
  key: 'act-1',
  label: 'Act 1',
  title: 'Temptation',
  heading: 'The Temptation',
  tagline: 'The moment Macbeth’s ambition begins to take control.',
  imageUrl: '',
  summary:
    'Macbeth is a respected Scottish soldier. After winning a battle, he meets three witches who predict he will become king. When part of their prophecy comes true, Macbeth begins considering how he could take the throne. Lady Macbeth encourages him to murder King Duncan. By the end of the act, Macbeth agrees to carry out the plan.',
  keyPoints: [
    { title: 'The Prophecy', text: 'The witches predict Macbeth will become king.' },
    { title: 'Macbeth’s Ambition', text: 'Macbeth begins imagining murdering Duncan.' },
    { title: 'The Decision', text: 'Lady Macbeth pressures Macbeth, and he agrees to kill Duncan.' },
  ],
  scenes: [
    {
      sceneKey: '1-1',
      label: 'Scene 1',
      title: 'The Witches Meet',
      blurb: 'Three witches plan to meet Macbeth after the battle.',
      imageUrl: '',
      whatHappens: 'In thunder and lightning, three witches agree to meet Macbeth on the heath once the battle is over.',
      whyItMatters: 'The play opens with the supernatural, so evil and confusion surround Macbeth before we meet him.',
      quote: { text: 'Fair is foul, and foul is fair.', speaker: 'The Witches' },
      keyAnalysis: 'The paradox warns that appearances will deceive throughout the play.',
      themes: ['Supernatural', 'Appearance vs Reality'],
      characters: [{ name: 'The Witches', imageUrl: '' }],
    },
    {
      sceneKey: '1-2',
      label: 'Scene 2',
      title: 'A Hero of Scotland',
      blurb: 'Macbeth is praised for his bravery in battle.',
      imageUrl: '',
      whatHappens: 'A wounded captain tells King Duncan how Macbeth fought bravely. Duncan gives Macbeth the title Thane of Cawdor.',
      whyItMatters: 'We hear Macbeth is loyal and brave, which makes his later fall more shocking.',
      quote: { text: 'For brave Macbeth—well he deserves that name—', speaker: 'Captain' },
      keyAnalysis: 'Violent battle imagery shows Macbeth is capable of brutal killing, even as a hero.',
      themes: ['Violence', 'Loyalty'],
      characters: [
        { name: 'Duncan', imageUrl: '' },
        { name: 'Captain', imageUrl: '' },
      ],
    },
    {
      sceneKey: '1-3',
      label: 'Scene 3',
      title: 'The Prophecy',
      blurb: 'The witches predict Macbeth will become king.',
      imageUrl: '',
      whatHappens:
        'The witches predict that Macbeth will become King, and Banquo’s children will also be kings. Soon after, Macbeth is told he is now Thane of Cawdor.',
      whyItMatters:
        'The prophecy sparks Macbeth’s ambition and makes the idea of kingship feel possible, setting him on the path to murder.',
      quote: { text: 'All hail, Macbeth, that shalt be king hereafter!', speaker: 'The Witches' },
      keyAnalysis: 'The witches use prophecy to tempt Macbeth and create a sense of destiny.',
      themes: ['Ambition', 'Supernatural'],
      characters: [
        { name: 'Macbeth', imageUrl: '' },
        { name: 'Banquo', imageUrl: '' },
      ],
    },
    {
      sceneKey: '1-4',
      label: 'Scene 4',
      title: 'Malcolm Named Heir',
      blurb: 'Duncan names his son Malcolm as heir to the throne.',
      imageUrl: '',
      whatHappens: 'Duncan thanks Macbeth, then names his son Malcolm Prince of Cumberland, heir to the throne.',
      whyItMatters: 'Malcolm now stands between Macbeth and the crown, so Macbeth’s thoughts turn darker.',
      quote: { text: 'Stars, hide your fires; Let not light see my black and deep desires.', speaker: 'Macbeth' },
      keyAnalysis: 'Light and dark imagery shows Macbeth already knows his desires are evil.',
      themes: ['Ambition', 'Deception'],
      characters: [
        { name: 'Macbeth', imageUrl: '' },
        { name: 'Duncan', imageUrl: '' },
        { name: 'Malcolm', imageUrl: '' },
      ],
    },
    {
      sceneKey: '1-5',
      label: 'Scene 5',
      title: 'Lady Macbeth’s Ambition',
      blurb: 'Lady Macbeth receives the news and plans Duncan’s murder.',
      imageUrl: '',
      whatHappens: 'Lady Macbeth reads Macbeth’s letter, calls on spirits to “unsex” her, and plans to kill Duncan that night.',
      whyItMatters: 'She becomes the driving force behind the murder and challenges expectations of women.',
      quote: { text: 'Look like th’ innocent flower, But be the serpent under’t.', speaker: 'Lady Macbeth' },
      keyAnalysis: 'The serpent links her to the Devil in Eden, mixing deception with temptation.',
      themes: ['Ambition', 'Gender'],
      characters: [
        { name: 'Lady Macbeth', imageUrl: '' },
        { name: 'Macbeth', imageUrl: '' },
      ],
    },
    {
      sceneKey: '1-6',
      label: 'Scene 6',
      title: 'Duncan Arrives',
      blurb: 'King Duncan arrives at Macbeth’s castle and is welcomed.',
      imageUrl: '',
      whatHappens: 'Duncan admires the pleasant castle and is greeted warmly by Lady Macbeth.',
      whyItMatters: 'Dramatic irony: the audience knows the welcome hides a murder plan.',
      quote: { text: 'This castle hath a pleasant seat.', speaker: 'Duncan' },
      keyAnalysis: 'Duncan’s trust echoes his mistake with the first Thane of Cawdor.',
      themes: ['Appearance vs Reality'],
      characters: [
        { name: 'Duncan', imageUrl: '' },
        { name: 'Lady Macbeth', imageUrl: '' },
      ],
    },
    {
      sceneKey: '1-7',
      label: 'Scene 7',
      title: 'Macbeth’s Dilemma',
      blurb: 'Macbeth struggles with the decision to kill Duncan but agrees to the plan.',
      imageUrl: '',
      whatHappens: 'Macbeth decides not to kill Duncan, but Lady Macbeth questions his courage until he agrees.',
      whyItMatters: 'Macbeth knows the murder is wrong, so his choice is his own responsibility.',
      quote: { text: 'I have no spur To prick the sides of my intent, but only Vaulting ambition.', speaker: 'Macbeth' },
      keyAnalysis: 'The horse-riding metaphor shows ambition is his only reason, and it will make him fall.',
      themes: ['Ambition', 'Guilt'],
      characters: [
        { name: 'Macbeth', imageUrl: '' },
        { name: 'Lady Macbeth', imageUrl: '' },
      ],
    },
  ],
  quotes: [
    {
      text: 'Fair is foul, and foul is fair.',
      speaker: 'The Witches',
      sceneKey: '1-1',
      sceneLabel: 'Act 1, Scene 1',
      meaning: 'Things aren’t always what they seem. Good and evil are reversed.',
      usefulFor: ['The Supernatural', 'Appearance vs Reality'],
      imageUrl: '',
    },
    {
      text: 'Stars, hide your fires; Let not light see my black and deep desires.',
      speaker: 'Macbeth',
      sceneKey: '1-4',
      sceneLabel: 'Act 1, Scene 4',
      meaning: 'Macbeth wants to conceal his dark ambition from others.',
      usefulFor: ['Ambition', 'Deception'],
      imageUrl: '',
    },
    {
      text: 'Look like th’ innocent flower, But be the serpent under’t.',
      speaker: 'Lady Macbeth',
      sceneKey: '1-5',
      sceneLabel: 'Act 1, Scene 5',
      meaning: 'Appear kind and innocent, but hide your true, dangerous intentions.',
      usefulFor: ['Appearance vs Reality', 'Manipulation'],
      imageUrl: '',
    },
  ],
  quoteTip: 'These three quotations can be used in multiple exam questions across theme and character.',
  quizKey: 'act-1',
};

export function mockAct(actKey: string): Act | null {
  if (actKey === ACT_1.key) return ACT_1;
  const summary = mockActSummaries.find((a) => a.key === actKey);
  if (!summary) return null;
  return {
    ...summary,
    heading: `The ${summary.title}`,
    tagline: 'This act arrives with the AI import. Act 1 shows the finished layout.',
    imageUrl: '',
    summary: 'The summary for this act arrives with the AI import.',
    keyPoints: [],
    scenes: [],
    quotes: [],
    quoteTip: '',
    quizKey: null,
  };
}

export const mockAct1Quiz: Quiz = {
  key: 'act-1',
  kind: 'check',
  title: 'Quick Check: Act 1',
  questions: [
    {
      id: 'q1',
      tag: 'Recall',
      prompt: 'Why does Macbeth begin considering becoming king?',
      options: [
        { id: 'a', label: 'Duncan promises him the throne.' },
        { id: 'b', label: 'The witches predict his future kingship.' },
        { id: 'c', label: 'Banquo encourages him to overthrow Duncan.' },
        { id: 'd', label: 'Macduff offers to help him.' },
      ],
      answerId: 'b',
      explanation:
        'The witches’ prophecy introduces the idea that Macbeth could become king, which sparks his ambition and makes him consider murder.',
      takeaway: 'The prophecy is the trigger for Macbeth’s dangerous ambition.',
    },
    {
      id: 'q2',
      tag: 'Recall',
      prompt: 'What new title is Macbeth given in Act 1?',
      options: [
        { id: 'a', label: 'Thane of Cawdor' },
        { id: 'b', label: 'Prince of Cumberland' },
        { id: 'c', label: 'Thane of Fife' },
        { id: 'd', label: 'Earl of Northumberland' },
      ],
      answerId: 'a',
      explanation: 'Duncan rewards Macbeth with the traitor Cawdor’s title, so the first prophecy comes true straight away.',
      takeaway: 'One prophecy coming true makes Macbeth believe the rest.',
    },
    {
      id: 'q3',
      tag: 'Understanding',
      prompt: 'Why is Malcolm being named Prince of Cumberland a problem for Macbeth?',
      options: [
        { id: 'a', label: 'It means Macbeth must leave Scotland.' },
        { id: 'b', label: 'Malcolm now stands between Macbeth and the throne.' },
        { id: 'c', label: 'Malcolm will take command of the army.' },
        { id: 'd', label: 'It makes Banquo the next king.' },
      ],
      answerId: 'b',
      explanation: 'As heir, Malcolm blocks Macbeth’s route to the crown, so Macbeth starts thinking about “black and deep desires”.',
    },
    {
      id: 'q4',
      tag: 'Analysis',
      prompt: 'What does Lady Macbeth mean by “Look like th’ innocent flower, / But be the serpent under’t”?',
      options: [
        { id: 'a', label: 'Macbeth should hide in the castle garden.' },
        { id: 'b', label: 'Macbeth should seem welcoming while hiding his plan to kill.' },
        { id: 'c', label: 'Duncan is more dangerous than he looks.' },
        { id: 'd', label: 'The witches cannot be trusted.' },
      ],
      answerId: 'b',
      explanation: 'She tells him to hide his murderous intent behind a friendly face; the serpent links her plan to evil and temptation.',
      takeaway: 'Appearance vs reality is at the heart of the plot.',
    },
    {
      id: 'q5',
      tag: 'Understanding',
      prompt: 'How does Lady Macbeth persuade Macbeth to go ahead with the murder in Scene 7?',
      options: [
        { id: 'a', label: 'She threatens to tell Duncan everything.' },
        { id: 'b', label: 'She questions his courage and his manhood.' },
        { id: 'c', label: 'She promises the witches will help them.' },
        { id: 'd', label: 'She offers to rule as queen alone.' },
      ],
      answerId: 'b',
      explanation: 'She calls him a coward and says he would be “so much more the man” if he did it, which wins him over.',
    },
  ],
};
