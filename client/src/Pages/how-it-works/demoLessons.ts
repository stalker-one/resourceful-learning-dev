/**
 * The free demo lessons on How it Works: one per year group, subjects rotated so a visitor sees
 * the breadth of Resourceful Learning. Each one walks the Skills Quest steps in miniature:
 * Overview, Watch, Read, Practice, Quiz, Master.
 *
 * These are marketing samples written for this page, not curriculum: the real lessons live in
 * Skill Quest's own content.
 */

export type StageKey = 'primary' | 'ks3' | 'gcse' | 'alevel';

export type Stage = { key: StageKey; label: string; range: string };

export const STAGES: Stage[] = [
  { key: 'primary', label: 'Primary', range: 'Reception – Year 6' },
  { key: 'ks3', label: 'KS3', range: 'Year 7 – Year 9' },
  { key: 'gcse', label: 'GCSE', range: 'Year 10 – Year 11' },
  { key: 'alevel', label: 'A-Level', range: 'Year 12 – Year 13' },
];

export type Tone = 'sky' | 'violet' | 'amber' | 'mint' | 'rose' | 'teal';

/** One picture card: a big emoji and a short label. */
export type Icon = { emoji: string; label: string };

export type Question = {
  prompt: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  explanation: string;
};

export type DemoLesson = {
  id: string;
  year: string;
  stage: StageKey;
  subject: string;
  unit: string;
  title: string;
  tone: Tone;
  /** The lesson's scene on its card and slides. */
  scene: string[];
  overview: string[];
  /** The explainer's scenes, played one after another. */
  video: { emoji: string; caption: string }[];
  slides: { heading: string; text: string; icons: Icon[] }[];
  practice: Question[];
  quiz: Question[];
};

export const DEMO_LESSONS: DemoLesson[] = [
  {
    id: 'reception',
    year: 'Reception',
    stage: 'primary',
    subject: 'Maths',
    unit: 'Unit 1: Sorting and matching',
    title: 'Exploring Colours and Sorting Toys',
    tone: 'rose',
    scene: ['🧸', '🚗', '⚽', '🎈'],
    overview: [
      'Spot the colour of everyday toys.',
      'Put toys that are the same into a group.',
      'Say why toys belong together.',
    ],
    video: [
      { emoji: '🧸', caption: 'The toy box is full! Let’s tidy it by sorting.' },
      { emoji: '🔴', caption: 'Find everything that is red. A red ball, a red car…' },
      { emoji: '🔵', caption: 'Now everything blue goes in the blue basket.' },
      { emoji: '🧺', caption: 'Each basket has toys that match. That is sorting!' },
    ],
    slides: [
      {
        heading: 'Sorting means putting things that match together',
        text: 'We can sort toys by their colour.',
        icons: [
          { emoji: '🔴', label: 'Red' },
          { emoji: '🔵', label: 'Blue' },
          { emoji: '🟡', label: 'Yellow' },
          { emoji: '🟢', label: 'Green' },
        ],
      },
      {
        heading: 'We can sort in other ways too',
        text: 'Toys can match by size, shape or what they do.',
        icons: [
          { emoji: '📏', label: 'Size' },
          { emoji: '🔺', label: 'Shape' },
          { emoji: '🚗', label: 'Things that go' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Which toy belongs in the red basket? 🧺',
        options: ['🍎 A red apple toy', '🐳 A blue whale', '🌻 A yellow flower'],
        answer: 0,
        explanation: 'The apple toy is red, so it matches the red basket.',
      },
      {
        prompt: 'Which one is the odd one out? 🔵 🔵 🟡 🔵',
        options: ['The blue ones', 'The yellow one'],
        answer: 1,
        explanation: 'Three are blue and one is yellow, so yellow is the odd one out.',
      },
    ],
    quiz: [
      {
        prompt: 'What does sorting mean?',
        options: ['Throwing toys away', 'Putting things that match together', 'Counting to ten'],
        answer: 1,
        explanation: 'Sorting is putting things that are the same in some way into a group.',
      },
      {
        prompt: 'A banana 🍌 and a duck 🦆 can go in the same group because they are…',
        options: ['Both yellow', 'Both big', 'Both animals'],
        answer: 0,
        explanation: 'They are both yellow, so they can be sorted by colour.',
      },
      {
        prompt: 'Which is another way to sort toys?',
        options: ['By size', 'By the day of the week', 'By the weather'],
        answer: 0,
        explanation: 'We can sort toys into big ones and small ones.',
      },
    ],
  },
  {
    id: 'year-1',
    year: 'Year 1',
    stage: 'primary',
    subject: 'Science',
    unit: 'Unit 1: Animals’ needs for survival',
    title: 'What Animals Need to Stay Healthy',
    tone: 'mint',
    scene: ['🦊', '🐰', '🦔', '🌳'],
    overview: [
      'Name the four things every animal needs.',
      'Explain why water and food keep animals alive.',
      'Spot how animals find shelter and stay safe.',
    ],
    video: [
      { emoji: '🦊', caption: 'Meet Fox. Just like you, Fox needs a few things to stay healthy.' },
      { emoji: '💧', caption: 'Every animal needs water to drink, every day.' },
      { emoji: '🥕', caption: 'Animals need the right food to give them energy.' },
      { emoji: '🏡', caption: 'A shelter keeps them warm, dry and safe from danger.' },
    ],
    slides: [
      {
        heading: 'What all animals need to stay healthy',
        text: 'Animals need a few important things to stay healthy and alive.',
        icons: [
          { emoji: '💧', label: 'Water' },
          { emoji: '🥗', label: 'Food' },
          { emoji: '🏠', label: 'Shelter' },
          { emoji: '💗', label: 'A safe environment' },
        ],
      },
      {
        heading: 'Different animals, different food',
        text: 'Some animals eat plants, some eat meat and some eat both.',
        icons: [
          { emoji: '🐰', label: 'Rabbit: plants' },
          { emoji: '🦊', label: 'Fox: both' },
          { emoji: '🦁', label: 'Lion: meat' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'A rabbit lives in a burrow underground. What does the burrow give it?',
        options: ['Food', 'Shelter', 'Water'],
        answer: 1,
        explanation: 'The burrow is the rabbit’s shelter: it keeps it warm and safe.',
      },
      {
        prompt: 'True or false: animals only need water once a week.',
        options: ['True', 'False'],
        answer: 1,
        explanation: 'False. Animals need water every day to stay healthy.',
      },
    ],
    quiz: [
      {
        prompt: 'Which of these do ALL animals need?',
        options: ['Toys', 'Water', 'A television'],
        answer: 1,
        explanation: 'Every animal needs water to stay alive.',
      },
      {
        prompt: 'Why do animals need food?',
        options: ['To give them energy', 'To keep their fur clean', 'To help them sleep'],
        answer: 0,
        explanation: 'Food gives animals the energy they need to move and grow.',
      },
      {
        prompt: 'A bird’s nest is an example of…',
        options: ['Food', 'Shelter', 'Exercise'],
        answer: 1,
        explanation: 'A nest is a shelter that keeps the bird and its eggs safe.',
      },
    ],
  },
  {
    id: 'year-2',
    year: 'Year 2',
    stage: 'primary',
    subject: 'English',
    unit: 'Unit 2: Describing words',
    title: 'Using Adjectives',
    tone: 'violet',
    scene: ['🐉', '✏️', '📖', '🌈'],
    overview: [
      'Know that an adjective describes a noun.',
      'Choose adjectives to make sentences more interesting.',
      'Use two adjectives with a comma between them.',
    ],
    video: [
      { emoji: '🐉', caption: 'Here is a dragon. That sentence is a bit plain…' },
      { emoji: '✨', caption: 'Adjectives are describing words. They tell us more about a noun.' },
      { emoji: '🔥', caption: 'A huge, fiery dragon! Now we can picture it.' },
      { emoji: '✏️', caption: 'Pick adjectives for size, colour, feel and mood.' },
    ],
    slides: [
      {
        heading: 'An adjective describes a noun',
        text: 'The adjective usually comes just before the noun: a fluffy cat.',
        icons: [
          { emoji: '📏', label: 'Size: tiny' },
          { emoji: '🎨', label: 'Colour: golden' },
          { emoji: '🖐️', label: 'Feel: spiky' },
          { emoji: '😊', label: 'Mood: cheerful' },
        ],
      },
      {
        heading: 'Two adjectives? Use a comma',
        text: 'The tall, green tree swayed in the wind.',
        icons: [
          { emoji: '🌳', label: 'tall, green tree' },
          { emoji: '🌊', label: 'cold, blue sea' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Which word is the adjective? “The sleepy cat yawned.”',
        options: ['sleepy', 'cat', 'yawned'],
        answer: 0,
        explanation: '“Sleepy” describes the cat, so it is the adjective.',
      },
      {
        prompt: 'Which sentence uses two adjectives correctly?',
        options: ['The big red bus', 'The big, red bus', 'The, big red bus'],
        answer: 1,
        explanation: 'A comma goes between two adjectives: the big, red bus.',
      },
    ],
    quiz: [
      {
        prompt: 'An adjective is a word that…',
        options: ['Describes a noun', 'Is an action', 'Joins two sentences'],
        answer: 0,
        explanation: 'Adjectives describe nouns: people, places and things.',
      },
      {
        prompt: 'Find the adjective: “We ate a delicious pie.”',
        options: ['ate', 'delicious', 'pie'],
        answer: 1,
        explanation: '“Delicious” tells us what the pie was like.',
      },
      {
        prompt: 'Which adjective best describes a lion’s roar?',
        options: ['quiet', 'mighty', 'soggy'],
        answer: 1,
        explanation: 'A lion’s roar is loud and powerful: mighty fits best.',
      },
    ],
  },
  {
    id: 'year-3',
    year: 'Year 3',
    stage: 'primary',
    subject: 'Maths',
    unit: 'Unit 6: Fractions',
    title: 'Introduction to Fractions',
    tone: 'amber',
    scene: ['🍕', '🍫', '🥧', '🍰'],
    overview: [
      'Know that a fraction is an equal part of a whole.',
      'Read the numerator and the denominator.',
      'Find a half and a quarter of a shape.',
    ],
    video: [
      { emoji: '🍕', caption: 'One pizza, four friends. How do we share it fairly?' },
      { emoji: '🔪', caption: 'Cut it into 4 equal parts. Each part is one quarter.' },
      { emoji: '½', caption: 'Two equal parts? Each one is a half.' },
      { emoji: '🧮', caption: 'The bottom number says how many equal parts there are.' },
    ],
    slides: [
      {
        heading: 'A fraction is an equal part of a whole',
        text: 'The parts must be the same size, or it is not a fair share.',
        icons: [
          { emoji: '½', label: 'One half' },
          { emoji: '⅓', label: 'One third' },
          { emoji: '¼', label: 'One quarter' },
        ],
      },
      {
        heading: 'Numerator over denominator',
        text: 'In ¾, the 4 is how many equal parts, and the 3 is how many we have.',
        icons: [
          { emoji: '⬆️', label: 'Numerator: parts we have' },
          { emoji: '⬇️', label: 'Denominator: equal parts' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'A chocolate bar has 4 equal pieces. You eat 1. What fraction did you eat?',
        options: ['1/2', '1/4', '4/1'],
        answer: 1,
        explanation: 'One piece out of four equal pieces is 1/4.',
      },
      {
        prompt: 'Which is bigger: 1/2 or 1/4 of the same pizza?',
        options: ['1/2', '1/4', 'They are the same'],
        answer: 0,
        explanation: 'Fewer parts means bigger parts, so 1/2 is bigger than 1/4.',
      },
    ],
    quiz: [
      {
        prompt: 'In the fraction 3/5, what is the denominator?',
        options: ['3', '5', '8'],
        answer: 1,
        explanation: 'The denominator is the bottom number: 5.',
      },
      {
        prompt: 'What is half of 8 sweets?',
        options: ['2', '4', '6'],
        answer: 1,
        explanation: 'Split 8 into 2 equal groups: 4 in each.',
      },
      {
        prompt: 'Which shape shows quarters?',
        options: ['A square cut into 4 equal parts', 'A square cut into 4 different sizes', 'A square cut into 2 parts'],
        answer: 0,
        explanation: 'Quarters are 4 equal parts.',
      },
    ],
  },
  {
    id: 'year-4',
    year: 'Year 4',
    stage: 'primary',
    subject: 'Science',
    unit: 'Unit 3: Animals including humans',
    title: 'The Digestive System',
    tone: 'teal',
    scene: ['🍎', '👄', '🫃', '⚡'],
    overview: [
      'Name the main parts of the digestive system.',
      'Describe what happens to food at each stage.',
      'Know the jobs of different types of teeth.',
    ],
    video: [
      { emoji: '🍎', caption: 'Bite! Your teeth break the apple into small pieces.' },
      { emoji: '🫗', caption: 'You swallow, and the food slides down the oesophagus.' },
      { emoji: '🫃', caption: 'In the stomach, acid and churning mash the food up.' },
      { emoji: '⚡', caption: 'The small intestine takes the nutrients into your blood.' },
    ],
    slides: [
      {
        heading: 'Food’s journey through the body',
        text: 'Mouth → oesophagus → stomach → small intestine → large intestine.',
        icons: [
          { emoji: '👄', label: 'Mouth' },
          { emoji: '⬇️', label: 'Oesophagus' },
          { emoji: '🫃', label: 'Stomach' },
          { emoji: '🌀', label: 'Intestines' },
        ],
      },
      {
        heading: 'Our teeth have different jobs',
        text: 'Incisors cut, canines tear and molars grind.',
        icons: [
          { emoji: '✂️', label: 'Incisors: cut' },
          { emoji: '🦷', label: 'Canines: tear' },
          { emoji: '⚙️', label: 'Molars: grind' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Which tube carries food from your mouth to your stomach?',
        options: ['The oesophagus', 'The small intestine', 'The windpipe'],
        answer: 0,
        explanation: 'The oesophagus is the food pipe that leads to the stomach.',
      },
      {
        prompt: 'Which teeth are best for grinding food?',
        options: ['Incisors', 'Canines', 'Molars'],
        answer: 2,
        explanation: 'Molars are wide and flat, perfect for grinding.',
      },
    ],
    quiz: [
      {
        prompt: 'Where are most nutrients absorbed into the blood?',
        options: ['The stomach', 'The small intestine', 'The mouth'],
        answer: 1,
        explanation: 'The small intestine absorbs nutrients into the blood.',
      },
      {
        prompt: 'What does the stomach use to break food down?',
        options: ['Acid and churning', 'Teeth', 'Air'],
        answer: 0,
        explanation: 'The stomach churns food with acid to break it down.',
      },
      {
        prompt: 'What is the job of the large intestine?',
        options: ['Cutting food', 'Absorbing water', 'Making saliva'],
        answer: 1,
        explanation: 'The large intestine absorbs water from what is left.',
      },
    ],
  },
  {
    id: 'year-5',
    year: 'Year 5',
    stage: 'primary',
    subject: 'Maths',
    unit: 'Unit 8: Decimals and percentages',
    title: 'Decimals and Percentages',
    tone: 'sky',
    scene: ['💯', '🔢', '🏷️', '📊'],
    overview: [
      'Know that per cent means “out of 100”.',
      'Convert between simple decimals and percentages.',
      'Use percentages in everyday problems.',
    ],
    video: [
      { emoji: '💯', caption: 'Per cent means “out of 100”. 50% is 50 out of 100.' },
      { emoji: '🔢', caption: '0.5 is five tenths, the same as 50 hundredths.' },
      { emoji: '🔁', caption: 'Multiply a decimal by 100 to get the percentage: 0.5 → 50%.' },
      { emoji: '🏷️', caption: 'A 25% off sale? That is a quarter off the price!' },
    ],
    slides: [
      {
        heading: 'Per cent means out of 100',
        text: 'A 100-square grid with 30 squares shaded shows 30%.',
        icons: [
          { emoji: '🟦', label: '30 out of 100' },
          { emoji: '➡️', label: '= 30%' },
          { emoji: '➡️', label: '= 0.3' },
        ],
      },
      {
        heading: 'Facts worth knowing by heart',
        text: 'These come up again and again.',
        icons: [
          { emoji: '½', label: '0.5 = 50%' },
          { emoji: '¼', label: '0.25 = 25%' },
          { emoji: '⅒', label: '0.1 = 10%' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Write 0.75 as a percentage.',
        options: ['7.5%', '75%', '0.75%'],
        answer: 1,
        explanation: '0.75 × 100 = 75, so 0.75 = 75%.',
      },
      {
        prompt: 'Write 40% as a decimal.',
        options: ['0.4', '4.0', '0.04'],
        answer: 0,
        explanation: '40 ÷ 100 = 0.4.',
      },
    ],
    quiz: [
      {
        prompt: 'What does “per cent” mean?',
        options: ['Out of 10', 'Out of 100', 'Out of 1000'],
        answer: 1,
        explanation: 'Per cent means out of one hundred.',
      },
      {
        prompt: 'Which is the same as 25%?',
        options: ['0.25', '2.5', '0.025'],
        answer: 0,
        explanation: '25 ÷ 100 = 0.25.',
      },
      {
        prompt: 'A £20 game is 10% off. How much do you save?',
        options: ['£1', '£2', '£10'],
        answer: 1,
        explanation: '10% of £20 is £20 ÷ 10 = £2.',
      },
    ],
  },
  {
    id: 'year-6',
    year: 'Year 6',
    stage: 'primary',
    subject: 'English',
    unit: 'Unit 4: Reading skills',
    title: 'Inference and Comprehension',
    tone: 'rose',
    scene: ['🕵️', '📖', '🔍', '💭'],
    overview: [
      'Know that inference means reading between the lines.',
      'Use clues in the text to work out feelings.',
      'Back up every answer with evidence.',
    ],
    video: [
      { emoji: '🕵️', caption: 'Readers are detectives. Writers leave clues, not answers.' },
      { emoji: '📖', caption: '“Sam slammed the door and stomped upstairs.”' },
      { emoji: '💭', caption: 'The text never says “angry”, but the clues tell us.' },
      { emoji: '🔍', caption: 'Point, Evidence, Explain: that is how you show it.' },
    ],
    slides: [
      {
        heading: 'Inference: reading between the lines',
        text: 'Use what the text says, plus what you know, to work out what it means.',
        icons: [
          { emoji: '📖', label: 'Text clue' },
          { emoji: '🧠', label: 'What I know' },
          { emoji: '💡', label: 'Inference' },
        ],
      },
      {
        heading: 'Prove it with Point, Evidence, Explain',
        text: 'Sam is angry (point) because he “slammed the door” (evidence), which shows… (explain).',
        icons: [
          { emoji: '👉', label: 'Point' },
          { emoji: '🧾', label: 'Evidence' },
          { emoji: '🗣️', label: 'Explain' },
        ],
      },
    ],
    practice: [
      {
        prompt: '“Mia’s hands shook as she opened the envelope.” How is Mia feeling?',
        options: ['Bored', 'Nervous', 'Sleepy'],
        answer: 1,
        explanation: 'Shaking hands are a clue that Mia is nervous.',
      },
      {
        prompt: '“The playground was empty and the lights were off.” What can we infer?',
        options: ['It is lunchtime', 'School has finished for the day', 'It is sports day'],
        answer: 1,
        explanation: 'No children and no lights suggest the school day is over.',
      },
    ],
    quiz: [
      {
        prompt: 'Inference means…',
        options: ['Copying the text', 'Working out what the text suggests', 'Counting the words'],
        answer: 1,
        explanation: 'Inference is using clues to work out what is not said directly.',
      },
      {
        prompt: '“He wiped his brow and gulped his water.” What can we infer?',
        options: ['He is hot and tired', 'He is cold', 'He is hungry'],
        answer: 0,
        explanation: 'Wiping his brow and gulping water suggest he is hot and tired.',
      },
      {
        prompt: 'What makes an inference answer strong?',
        options: ['A long answer', 'Evidence from the text', 'Big words'],
        answer: 1,
        explanation: 'Quoting the text as evidence proves your point.',
      },
    ],
  },
  {
    id: 'year-7',
    year: 'Year 7',
    stage: 'ks3',
    subject: 'Maths',
    unit: 'Unit 3: Algebraic thinking',
    title: 'Introduction to Algebra',
    tone: 'violet',
    scene: ['🔤', '➕', '⚖️', '🧩'],
    overview: [
      'Use letters to stand for unknown numbers.',
      'Simplify expressions by collecting like terms.',
      'Substitute values into an expression.',
    ],
    video: [
      { emoji: '📦', caption: 'A box holds an unknown number of sweets. Call it x.' },
      { emoji: '➕', caption: 'Two boxes and 3 extra sweets: 2x + 3.' },
      { emoji: '🧺', caption: 'Like terms go together: 2x + 4x = 6x.' },
      { emoji: '🔢', caption: 'If x = 5, then 2x + 3 = 13.' },
    ],
    slides: [
      {
        heading: 'Letters stand for numbers',
        text: 'In algebra, a letter is a number we don’t know yet.',
        icons: [
          { emoji: '🔤', label: 'x is a variable' },
          { emoji: '✖️', label: '3x means 3 × x' },
          { emoji: '➗', label: 'x/2 means x ÷ 2' },
        ],
      },
      {
        heading: 'Collect like terms',
        text: '3a + 2b + 4a = 7a + 2b. Only terms with the same letter combine.',
        icons: [
          { emoji: '🍎', label: '3a + 4a = 7a' },
          { emoji: '🍌', label: '2b stays 2b' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Simplify 5y + 2y.',
        options: ['7y', '10y', '7y²'],
        answer: 0,
        explanation: '5 lots of y plus 2 lots of y is 7y.',
      },
      {
        prompt: 'If n = 4, what is 3n − 2?',
        options: ['10', '12', '32'],
        answer: 0,
        explanation: '3 × 4 = 12, and 12 − 2 = 10.',
      },
    ],
    quiz: [
      {
        prompt: 'What does 4m mean?',
        options: ['4 + m', '4 × m', 'm − 4'],
        answer: 1,
        explanation: 'A number next to a letter means multiply.',
      },
      {
        prompt: 'Simplify 2a + 3b + 5a.',
        options: ['10ab', '7a + 3b', '5a + 5b'],
        answer: 1,
        explanation: '2a + 5a = 7a; the 3b stays as it is.',
      },
      {
        prompt: 'If x = 3, what is x² + 1?',
        options: ['7', '10', '9'],
        answer: 1,
        explanation: '3² = 9, and 9 + 1 = 10.',
      },
    ],
  },
  {
    id: 'year-8',
    year: 'Year 8',
    stage: 'ks3',
    subject: 'Biology',
    unit: 'Unit 2: Breathing and respiration',
    title: 'The Human Respiratory System',
    tone: 'sky',
    scene: ['🫁', '🌬️', '❤️', '🩸'],
    overview: [
      'Label the main parts of the respiratory system.',
      'Explain how we breathe in and out.',
      'Describe gas exchange in the alveoli.',
    ],
    video: [
      { emoji: '🌬️', caption: 'Breathe in: air rushes down the trachea.' },
      { emoji: '🫁', caption: 'It splits into bronchi, then tiny bronchioles.' },
      { emoji: '🫧', caption: 'At the alveoli, oxygen passes into the blood.' },
      { emoji: '💨', caption: 'Carbon dioxide moves out, and we breathe it away.' },
    ],
    slides: [
      {
        heading: 'The path of air',
        text: 'Nose/mouth → trachea → bronchi → bronchioles → alveoli.',
        icons: [
          { emoji: '👃', label: 'Nose and mouth' },
          { emoji: '🫁', label: 'Trachea and bronchi' },
          { emoji: '🫧', label: 'Alveoli' },
        ],
      },
      {
        heading: 'Breathing in',
        text: 'The diaphragm contracts and flattens, the ribs move up and out, and air is drawn in.',
        icons: [
          { emoji: '⬇️', label: 'Diaphragm down' },
          { emoji: '⬆️', label: 'Ribs up and out' },
          { emoji: '🌬️', label: 'Air in' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Where does gas exchange happen?',
        options: ['The trachea', 'The alveoli', 'The diaphragm'],
        answer: 1,
        explanation: 'The alveoli are tiny air sacs where oxygen and carbon dioxide swap.',
      },
      {
        prompt: 'When you breathe in, the diaphragm…',
        options: ['Contracts and flattens', 'Relaxes and domes up', 'Does nothing'],
        answer: 0,
        explanation: 'It contracts and flattens, making more space in the chest.',
      },
    ],
    quiz: [
      {
        prompt: 'Which gas passes from the alveoli into the blood?',
        options: ['Carbon dioxide', 'Oxygen', 'Nitrogen'],
        answer: 1,
        explanation: 'Oxygen diffuses from the alveoli into the blood.',
      },
      {
        prompt: 'What is the windpipe also called?',
        options: ['Trachea', 'Oesophagus', 'Bronchiole'],
        answer: 0,
        explanation: 'The trachea is the windpipe.',
      },
      {
        prompt: 'Why are alveoli good at gas exchange?',
        options: ['Thick walls', 'Large surface area and thin walls', 'They are made of bone'],
        answer: 1,
        explanation: 'Thin walls and a huge surface area make diffusion fast.',
      },
    ],
  },
  {
    id: 'year-9',
    year: 'Year 9',
    stage: 'ks3',
    subject: 'Chemistry',
    unit: 'Unit 1: The particle model and atoms',
    title: 'Atoms and Elements',
    tone: 'teal',
    scene: ['⚛️', '🧪', '🔬', '📋'],
    overview: [
      'Describe the structure of an atom.',
      'Know what makes an element an element.',
      'Read symbols from the periodic table.',
    ],
    video: [
      { emoji: '⚛️', caption: 'Everything is made of atoms, far too small to see.' },
      { emoji: '🎯', caption: 'At the centre: a nucleus of protons and neutrons.' },
      { emoji: '🌀', caption: 'Around it, electrons move in shells.' },
      { emoji: '📋', caption: 'An element contains only one type of atom.' },
    ],
    slides: [
      {
        heading: 'Inside an atom',
        text: 'Protons are positive, neutrons are neutral and electrons are negative.',
        icons: [
          { emoji: '➕', label: 'Proton: +1' },
          { emoji: '⚪', label: 'Neutron: 0' },
          { emoji: '➖', label: 'Electron: −1' },
        ],
      },
      {
        heading: 'Elements and symbols',
        text: 'Each element has a symbol of one or two letters.',
        icons: [
          { emoji: '🫧', label: 'O: oxygen' },
          { emoji: '🪙', label: 'Au: gold' },
          { emoji: '🧂', label: 'Na: sodium' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Which particle has a negative charge?',
        options: ['Proton', 'Neutron', 'Electron'],
        answer: 2,
        explanation: 'Electrons carry a negative charge.',
      },
      {
        prompt: 'What is the symbol for iron?',
        options: ['Ir', 'Fe', 'I'],
        answer: 1,
        explanation: 'Iron is Fe, from its Latin name, ferrum.',
      },
    ],
    quiz: [
      {
        prompt: 'An element is a substance made of…',
        options: ['Only one type of atom', 'Two types of atom bonded', 'Any mixture'],
        answer: 0,
        explanation: 'An element contains only one type of atom.',
      },
      {
        prompt: 'Where are protons found?',
        options: ['In the shells', 'In the nucleus', 'Outside the atom'],
        answer: 1,
        explanation: 'Protons and neutrons are in the nucleus.',
      },
      {
        prompt: 'An atom has 6 protons. How many electrons does it have?',
        options: ['3', '6', '12'],
        answer: 1,
        explanation: 'A neutral atom has equal numbers of protons and electrons.',
      },
    ],
  },
  {
    id: 'year-10',
    year: 'Year 10',
    stage: 'gcse',
    subject: 'Physics',
    unit: 'Unit 1: Energy',
    title: 'Energy Stores and Transfers',
    tone: 'amber',
    scene: ['⚡', '🔋', '🎢', '🔥'],
    overview: [
      'Name the main energy stores.',
      'Describe energy transfers between stores.',
      'Apply the conservation of energy.',
    ],
    video: [
      { emoji: '🎢', caption: 'A rollercoaster at the top has a full gravitational store.' },
      { emoji: '⬇️', caption: 'As it drops, energy moves into its kinetic store.' },
      { emoji: '🔥', caption: 'Some is dissipated by friction, heating the track.' },
      { emoji: '♻️', caption: 'Energy is never created or destroyed, only transferred.' },
    ],
    slides: [
      {
        heading: 'Energy stores',
        text: 'Energy is held in stores, and transferred between them.',
        icons: [
          { emoji: '🏃', label: 'Kinetic' },
          { emoji: '⛰️', label: 'Gravitational potential' },
          { emoji: '🔥', label: 'Thermal' },
          { emoji: '🔋', label: 'Chemical' },
        ],
      },
      {
        heading: 'Ways energy is transferred',
        text: 'Mechanically, electrically, by heating and by radiation.',
        icons: [
          { emoji: '⚙️', label: 'Mechanical' },
          { emoji: '🔌', label: 'Electrical' },
          { emoji: '☀️', label: 'Radiation' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'A battery powers a torch. Which store does the energy come from?',
        options: ['Chemical', 'Kinetic', 'Elastic potential'],
        answer: 0,
        explanation: 'Batteries store energy in their chemical store.',
      },
      {
        prompt: 'A ball falls from a shelf. Which store decreases?',
        options: ['Kinetic', 'Gravitational potential', 'Nuclear'],
        answer: 1,
        explanation: 'As it falls, its gravitational potential store empties into kinetic.',
      },
    ],
    quiz: [
      {
        prompt: 'The conservation of energy says energy…',
        options: ['Can be destroyed', 'Is created by machines', 'Is only transferred, never created or destroyed'],
        answer: 2,
        explanation: 'Total energy stays the same; it only moves between stores.',
      },
      {
        prompt: 'Rubbing your hands transfers energy mainly to the…',
        options: ['Thermal store', 'Chemical store', 'Nuclear store'],
        answer: 0,
        explanation: 'Friction heats your hands: energy goes to the thermal store.',
      },
      {
        prompt: 'A stretched spring stores energy in its…',
        options: ['Kinetic store', 'Elastic potential store', 'Magnetic store'],
        answer: 1,
        explanation: 'Stretched or squashed objects have an elastic potential store.',
      },
    ],
  },
  {
    id: 'year-11',
    year: 'Year 11',
    stage: 'gcse',
    subject: 'Maths',
    unit: 'Unit 5: Quadratics',
    title: 'Solving Quadratic Equations',
    tone: 'violet',
    scene: ['📈', '✖️', '🔣', '🎯'],
    overview: [
      'Solve quadratics by factorising.',
      'Use the quadratic formula.',
      'Link solutions to where a graph crosses the x-axis.',
    ],
    video: [
      { emoji: '📈', caption: 'A quadratic has an x² term. Its graph is a U-shaped parabola.' },
      { emoji: '🔣', caption: 'x² + 5x + 6 = 0 factorises to (x + 2)(x + 3) = 0.' },
      { emoji: '0️⃣', caption: 'If two things multiply to 0, one of them must be 0.' },
      { emoji: '🎯', caption: 'So x = −2 or x = −3: where the graph crosses the axis.' },
    ],
    slides: [
      {
        heading: 'Solving by factorising',
        text: 'Find two numbers that multiply to c and add to b.',
        icons: [
          { emoji: '✖️', label: 'Multiply to 6' },
          { emoji: '➕', label: 'Add to 5' },
          { emoji: '✅', label: '2 and 3' },
        ],
      },
      {
        heading: 'When it won’t factorise',
        text: 'Use x = (−b ± √(b² − 4ac)) ÷ 2a.',
        icons: [
          { emoji: '🧮', label: 'Find a, b and c' },
          { emoji: '√', label: 'Work out b² − 4ac' },
          { emoji: '±', label: 'Two answers' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Factorise x² + 7x + 12.',
        options: ['(x + 3)(x + 4)', '(x + 2)(x + 6)', '(x + 1)(x + 12)'],
        answer: 0,
        explanation: '3 × 4 = 12 and 3 + 4 = 7.',
      },
      {
        prompt: 'Solve (x − 5)(x + 1) = 0.',
        options: ['x = 5 or x = −1', 'x = −5 or x = 1', 'x = 5 only'],
        answer: 0,
        explanation: 'Set each bracket to 0: x − 5 = 0 or x + 1 = 0.',
      },
    ],
    quiz: [
      {
        prompt: 'Solve x² − 9 = 0.',
        options: ['x = 3 only', 'x = 3 or x = −3', 'x = 9'],
        answer: 1,
        explanation: 'x² = 9, so x = ±3.',
      },
      {
        prompt: 'In 2x² + 3x − 5 = 0, what is a?',
        options: ['2', '3', '−5'],
        answer: 0,
        explanation: 'a is the coefficient of x²: 2.',
      },
      {
        prompt: 'The solutions of a quadratic show where its graph…',
        options: ['Crosses the y-axis', 'Crosses the x-axis', 'Reaches its maximum'],
        answer: 1,
        explanation: 'The roots are where the curve meets the x-axis.',
      },
    ],
  },
  {
    id: 'year-12',
    year: 'Year 12',
    stage: 'alevel',
    subject: 'Biology',
    unit: 'Unit 2: Cells',
    title: 'Cell Structure',
    tone: 'mint',
    scene: ['🔬', '🧫', '🧬', '🦠'],
    overview: [
      'Compare eukaryotic and prokaryotic cells.',
      'Describe the function of key organelles.',
      'Link each structure to its role.',
    ],
    video: [
      { emoji: '🔬', caption: 'Under the electron microscope, a cell is a busy factory.' },
      { emoji: '🧬', caption: 'The nucleus holds DNA, the instructions for the cell.' },
      { emoji: '⚡', caption: 'Mitochondria carry out aerobic respiration, releasing ATP.' },
      { emoji: '📦', caption: 'Ribosomes, ER and the Golgi make and ship proteins.' },
    ],
    slides: [
      {
        heading: 'Key organelles',
        text: 'Each organelle has a structure suited to its function.',
        icons: [
          { emoji: '🧬', label: 'Nucleus: DNA' },
          { emoji: '⚡', label: 'Mitochondria: ATP' },
          { emoji: '🏭', label: 'Ribosomes: proteins' },
          { emoji: '📦', label: 'Golgi: packaging' },
        ],
      },
      {
        heading: 'Eukaryotic vs prokaryotic',
        text: 'Prokaryotes have no nucleus: their DNA is free in the cytoplasm.',
        icons: [
          { emoji: '🧫', label: 'Eukaryotic: nucleus' },
          { emoji: '🦠', label: 'Prokaryotic: no nucleus' },
          { emoji: '⭕', label: 'Plasmids in bacteria' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Which organelle is the site of aerobic respiration?',
        options: ['Ribosome', 'Mitochondrion', 'Golgi apparatus'],
        answer: 1,
        explanation: 'Mitochondria carry out aerobic respiration, producing ATP.',
      },
      {
        prompt: 'Which structure is found in prokaryotic cells but not animal cells?',
        options: ['Nucleus', 'Plasmid', 'Mitochondrion'],
        answer: 1,
        explanation: 'Plasmids are small loops of DNA found in prokaryotes.',
      },
    ],
    quiz: [
      {
        prompt: 'What is the function of ribosomes?',
        options: ['Protein synthesis', 'Lipid storage', 'Cell division'],
        answer: 0,
        explanation: 'Ribosomes are the site of protein synthesis.',
      },
      {
        prompt: 'Which organelle modifies and packages proteins?',
        options: ['Golgi apparatus', 'Lysosome', 'Nucleolus'],
        answer: 0,
        explanation: 'The Golgi modifies proteins and packages them into vesicles.',
      },
      {
        prompt: 'Prokaryotic ribosomes are…',
        options: ['70S, smaller than eukaryotic', '80S, larger than eukaryotic', 'Not present'],
        answer: 0,
        explanation: 'Prokaryotes have smaller 70S ribosomes; eukaryotes have 80S.',
      },
    ],
  },
  {
    id: 'year-13',
    year: 'Year 13',
    stage: 'alevel',
    subject: 'Maths',
    unit: 'Unit 7: Integration',
    title: 'Integration',
    tone: 'sky',
    scene: ['∫', '📐', '📈', '🧮'],
    overview: [
      'Integrate powers of x.',
      'Use limits to find a definite integral.',
      'Find the area under a curve.',
    ],
    video: [
      { emoji: '🔁', caption: 'Integration is the reverse of differentiation.' },
      { emoji: '⬆️', caption: 'Add one to the power, then divide by the new power.' },
      { emoji: '➕', caption: 'Indefinite integrals need + c, the constant of integration.' },
      { emoji: '📐', caption: 'With limits, the integral gives the area under the curve.' },
    ],
    slides: [
      {
        heading: 'The power rule',
        text: '∫ xⁿ dx = xⁿ⁺¹ ÷ (n + 1) + c, for n ≠ −1.',
        icons: [
          { emoji: '⬆️', label: 'Raise the power' },
          { emoji: '➗', label: 'Divide by it' },
          { emoji: '➕', label: 'Add + c' },
        ],
      },
      {
        heading: 'Definite integrals',
        text: 'Integrate, then subtract: F(b) − F(a).',
        icons: [
          { emoji: '🔝', label: 'Upper limit b' },
          { emoji: '🔽', label: 'Lower limit a' },
          { emoji: '📐', label: 'Area under the curve' },
        ],
      },
    ],
    practice: [
      {
        prompt: 'Find ∫ 3x² dx.',
        options: ['x³ + c', '6x + c', '3x³ + c'],
        answer: 0,
        explanation: '3 × x³ ÷ 3 = x³, plus c.',
      },
      {
        prompt: 'Evaluate ∫₀² 2x dx.',
        options: ['2', '4', '8'],
        answer: 1,
        explanation: '∫ 2x dx = x². Then 2² − 0² = 4.',
      },
    ],
    quiz: [
      {
        prompt: 'Find ∫ x⁴ dx.',
        options: ['x⁵/5 + c', '4x³ + c', 'x⁵ + c'],
        answer: 0,
        explanation: 'Raise the power to 5 and divide by 5.',
      },
      {
        prompt: 'Why do indefinite integrals include + c?',
        options: ['Constants differentiate to 0', 'It is a typo', 'To make the answer bigger'],
        answer: 0,
        explanation: 'Any constant disappears when differentiated, so we add + c.',
      },
      {
        prompt: 'Evaluate ∫₁³ 1 dx.',
        options: ['1', '2', '3'],
        answer: 1,
        explanation: '∫ 1 dx = x, so 3 − 1 = 2.',
      },
    ],
  },
];

export function lessonsFor(stage: StageKey): DemoLesson[] {
  return DEMO_LESSONS.filter((l) => l.stage === stage);
}

export function findLesson(id: string | null | undefined): DemoLesson | null {
  return DEMO_LESSONS.find((l) => l.id === id) ?? null;
}
