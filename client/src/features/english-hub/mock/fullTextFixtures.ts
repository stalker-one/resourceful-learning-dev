import type { FullTextPart, FullTextScene } from '../types';

/**
 * Macbeth as the #923 contract will return it. Act 1 Scene 1 is the full (public-domain) text with
 * notes; every other scene is a short stand-in until the AI import (#924) fills the real text.
 */

const SCENE_TITLES: string[][] = [
  [
    'The Witches Meet',
    'A Bloody Battle',
    'The Prophecies',
    'Duncan Names Malcolm',
    'Lady Macbeth’s Ambition',
    'Duncan Arrives',
    'Macbeth Debates the Murder',
  ],
  ['The Dagger', 'The Murder of Duncan', 'The Porter and the Discovery', 'Strange Omens'],
  [
    'Banquo’s Suspicion',
    'A Mind Full of Scorpions',
    'Banquo Is Murdered',
    'The Banquet and the Ghost',
    'Hecate',
    'Lennox’s Doubts',
  ],
  ['The Apparitions', 'Lady Macduff’s Murder', 'Malcolm Tests Macduff'],
  [
    'Lady Macbeth Sleepwalks',
    'The Rebels Gather',
    'Macbeth Prepares',
    'Birnam Wood',
    'Tomorrow and Tomorrow',
    'The Attack',
    'Young Siward',
    'Macbeth Is Killed',
  ],
];

export const mockFullTextParts: FullTextPart[] = SCENE_TITLES.map((titles, a) => ({
  key: `act-${a + 1}`,
  label: `Act ${a + 1}`,
  scenes: titles.map((title, s) => ({ key: `${a + 1}-${s + 1}`, label: `Scene ${s + 1}`, title })),
}));

export const mockFullTextSceneKeys: string[] = mockFullTextParts.flatMap((p) => p.scenes.map((s) => s.key));

const ACT_1_SCENE_1: FullTextScene = {
  key: '1-1',
  label: 'Scene 1',
  title: 'The Witches Meet',
  location: 'An open place.',
  lines: [
    { id: 'l1', kind: 'direction', text: 'Thunder and lightning. Enter three Witches.' },
    { id: 'l2', kind: 'speech', speaker: 'First Witch', text: 'When shall we three meet again?' },
    { id: 'l3', kind: 'speech', text: 'In thunder, lightning, or in rain?' },
    { id: 'l4', kind: 'speech', speaker: 'Second Witch', text: 'When the hurlyburly’s done,', noteId: 'n1' },
    { id: 'l5', kind: 'speech', text: 'When the battle’s lost and won.' },
    { id: 'l6', kind: 'speech', speaker: 'Third Witch', text: 'That will be ere the set of sun.' },
    { id: 'l7', kind: 'speech', speaker: 'First Witch', text: 'Where the place?' },
    { id: 'l8', kind: 'speech', speaker: 'Second Witch', text: 'Upon the heath.' },
    { id: 'l9', kind: 'speech', speaker: 'Third Witch', text: 'There to meet with Macbeth.', noteId: 'n2' },
    { id: 'l10', kind: 'speech', speaker: 'First Witch', text: 'I come, Graymalkin!' },
    { id: 'l11', kind: 'speech', speaker: 'Second Witch', text: 'Paddock calls.' },
    { id: 'l12', kind: 'speech', speaker: 'Third Witch', text: 'Anon.' },
    { id: 'l13', kind: 'speech', speaker: 'All', text: 'Fair is foul, and foul is fair:', noteId: 'n3' },
    { id: 'l14', kind: 'speech', text: 'Hover through the fog and filthy air.' },
    { id: 'l15', kind: 'direction', text: 'Exeunt.' },
  ],
  notes: [
    {
      id: 'n1',
      quote: 'When the hurlyburly’s done,',
      meaning: 'When the fighting and chaos are over.',
      simpleEnglish: 'The witch is referring to the end of a battle.',
      whyItMatters:
        'It establishes the play’s atmosphere of conflict and violence, which runs throughout Macbeth.',
      analysis:
        '“Hurlyburly” is an onomatopoeic, almost childish word for the noise of war. Putting it in the mouths of the witches makes bloodshed sound like a game to them.',
      related: [
        { kind: 'theme', label: 'Themes: Violence', sectionKey: 'themes' },
        { kind: 'context', label: 'Context: War in Scotland', sectionKey: 'context' },
        { kind: 'quotation', label: 'Key Quotations: “Fair is foul…”', sectionKey: 'quotations' },
      ],
    },
    {
      id: 'n2',
      quote: 'There to meet with Macbeth.',
      meaning: 'The witches plan to meet Macbeth on the heath.',
      simpleEnglish: 'The witches already know who they are waiting for.',
      whyItMatters:
        'Macbeth is named before we ever see him, linking him to the supernatural from the very start.',
      analysis:
        'Ending the rhyming exchange on his name gives it the weight of a spell: the audience meets Macbeth as the witches’ target.',
      related: [
        { kind: 'character', label: 'Characters: Macbeth', sectionKey: 'characters' },
        { kind: 'theme', label: 'Themes: The supernatural', sectionKey: 'themes' },
      ],
    },
    {
      id: 'n3',
      quote: 'Fair is foul, and foul is fair:',
      meaning: 'What seems good is bad, and what seems bad is good.',
      simpleEnglish: 'Nothing in this play is what it appears to be.',
      whyItMatters:
        'It sets up appearance versus reality, a theme that shapes Macbeth, Lady Macbeth and the whole plot.',
      analysis:
        'The chiasmus (fair / foul / foul / fair) turns the line back on itself, mirroring a world where moral order is reversed.',
      related: [
        { kind: 'theme', label: 'Themes: Appearance and reality', sectionKey: 'themes' },
        { kind: 'quotation', label: 'Key Quotations: “Fair is foul…”', sectionKey: 'quotations' },
      ],
    },
  ],
  recap: {
    whatHappened: 'Three witches meet during a storm and agree to meet Macbeth.',
    whyItMatters: 'It introduces the supernatural and establishes an atmosphere of uncertainty.',
    quote: 'Fair is foul, and foul is fair.',
    checkHref: '/english-hub/macbeth/act-by-act?act=act-1',
  },
};

/** Full scene for a key, or a stand-in so every Next / Previous step in the mock lands somewhere. */
export function mockFullTextScene(sceneKey: string): FullTextScene | null {
  if (sceneKey === ACT_1_SCENE_1.key) return ACT_1_SCENE_1;
  const summary = mockFullTextParts.flatMap((p) => p.scenes).find((s) => s.key === sceneKey);
  if (!summary) return null;
  return {
    key: summary.key,
    label: summary.label,
    title: summary.title,
    location: '',
    lines: [
      {
        id: `${sceneKey}-l1`,
        kind: 'paragraph',
        text: 'The text of this scene arrives with the AI import. Act 1 Scene 1 shows the finished layout.',
      },
    ],
    notes: [],
    recap: null,
  };
}
