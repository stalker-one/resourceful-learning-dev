import {
  ATTEMPTS_MAX,
  HINTS_PER_ROUND,
  TOTAL_ROUNDS,
  XP_CORRECT,
  XP_NO_HINT_BONUS,
  type PublicGame,
  type RoundResult,
  type WordQuestContext,
  type WordQuestDifficulty,
  type WordQuestMode,
} from '../../features/word-quest/types';

type SecretWord = {
  term: string;
  definition: string;
  clue: string;
  context: WordQuestContext;
};

type InternalGame = {
  id: string;
  mode: WordQuestMode;
  difficulty: WordQuestDifficulty;
  roundIndex: number;
  guessed: string[];
  hintsLeft: number;
  attemptsLeft: number;
  usedHintThisRound: boolean;
  xp: number;
  wins: boolean[];
  status: PublicGame['status'];
  roundResult: RoundResult | null;
};

const BANKS: Record<WordQuestMode, SecretWord[]> = {
  fun: [
    word('HEART', 'The organ that pumps blood around the body.', 'It beats in your chest.', 'Fun', 'KS2', 'Body'),
    word('BRAIN', 'The organ that controls thought and movement.', 'It lives inside the skull.', 'Fun', 'KS2', 'Body'),
    word('QUEST', 'A long search or adventure.', 'Knights go on one of these.', 'Fun', 'KS2', 'Stories'),
    word('SPARK', 'A tiny flash of light or an idea.', 'It can start a fire — or a thought.', 'Fun', 'KS2', 'Ideas'),
    word('DREAM', 'Images and stories the mind makes while you sleep.', 'You have these at night.', 'Fun', 'KS2', 'Mind'),
    word('LIGHT', 'What lets us see; it travels in waves.', 'The opposite of dark.', 'Fun', 'KS2', 'Senses'),
    word('STORY', 'A telling of events, real or imagined.', 'Books are full of them.', 'Fun', 'KS2', 'English'),
    word('MUSIC', 'Organised sound made for listening.', 'You can sing or play it.', 'Fun', 'KS2', 'Arts'),
    word('PEACE', 'A time without fighting or worry.', 'The opposite of war.', 'Fun', 'KS2', 'Values'),
    word('HAPPY', 'Feeling glad or pleased.', 'A smile often means this.', 'Fun', 'KS2', 'Feelings'),
  ],
  maths: [
    word('RATIO', 'A comparison of two quantities.', 'Written with a colon, like 2:1.', 'Maths', 'KS3', 'Number'),
    word('PRIME', 'A number with exactly two factors: 1 and itself.', '2, 3, 5 and 7 are examples.', 'Maths', 'KS3', 'Number'),
    word('ANGLE', 'The amount of turn between two lines.', 'Measured in degrees.', 'Maths', 'KS3', 'Geometry'),
    word('DIGIT', 'A single numeral from 0 to 9.', 'There are ten of these.', 'Maths', 'KS2', 'Number'),
    word('GRAPH', 'A drawing that shows data or a relationship.', 'Axes and plots live here.', 'Maths', 'KS3', 'Data'),
    word('SLOPE', 'How steep a line is; also called gradient.', 'Rise over run.', 'Maths', 'KS4', 'Algebra'),
    word('POWER', 'A number multiplied by itself a given number of times.', 'Shown as a small index.', 'Maths', 'KS3', 'Number'),
    word('INDEX', 'The small number that shows a power.', 'In 2³, this is 3.', 'Maths', 'KS3', 'Number'),
    word('VALUE', 'The amount a number or expression is worth.', 'What something equals.', 'Maths', 'KS2', 'Number'),
    word('TOTAL', 'The result of adding quantities together.', 'The whole amount.', 'Maths', 'KS2', 'Number'),
  ],
  biology: [
    word('CELL', 'The smallest unit of a living organism.', 'The building block of life.', 'Biology', 'KS3', 'Cells'),
    word('GENE', 'A section of DNA that codes for a trait.', 'You inherit these from parents.', 'Biology', 'KS4', 'Genetics'),
    word('ORGAN', 'A group of tissues that does a job in the body.', 'The heart is one.', 'Biology', 'KS3', 'Organisation'),
    word('TISSUE', 'A group of similar cells working together.', 'Muscle is an example.', 'Biology', 'KS3', 'Organisation'),
    word('ENZYME', 'A protein that speeds up a reaction.', 'A biological catalyst.', 'Biology', 'KS4', 'Enzymes'),
    word('NERVE', 'A bundle of fibres that carries signals.', 'It links the brain to the body.', 'Biology', 'KS3', 'Nervous system'),
    word('BLOOD', 'The fluid that carries oxygen and nutrients.', 'It travels in vessels.', 'Biology', 'KS3', 'Circulation'),
    word('ALGAE', 'Simple plant-like organisms, often in water.', 'They can make a pond green.', 'Biology', 'KS3', 'Ecology'),
    word('SPORE', 'A reproductive cell in fungi and some plants.', 'Ferns release these.', 'Biology', 'KS3', 'Reproduction'),
    word('VIRUS', 'A tiny particle that can only reproduce inside a host.', 'Not a cell, but it can infect one.', 'Biology', 'KS4', 'Infection'),
  ],
  chemistry: [
    word('ATOM', 'The smallest particle of an element.', 'Made of protons, neutrons and electrons.', 'Chemistry', 'KS3', 'Atomic structure'),
    word('ION', 'An atom or group of atoms with a charge.', 'Formed by gaining or losing electrons.', 'Chemistry', 'KS4', 'Bonding'),
    word('BOND', 'A force that holds atoms together.', 'Ionic or covalent, for example.', 'Chemistry', 'KS3', 'Bonding'),
    word('ACID', 'A substance that donates H+ in solution.', 'It turns universal indicator red.', 'Chemistry', 'KS3', 'Acids'),
    word('SALT', 'A compound formed when an acid reacts with a base.', 'Sodium chloride is one.', 'Chemistry', 'KS3', 'Acids'),
    word('METAL', 'An element that is typically shiny and conducts well.', 'Found on the left of the periodic table.', 'Chemistry', 'KS3', 'Elements'),
    word('MOLE', 'The SI unit for amount of substance.', 'About 6 × 10²³ particles.', 'Chemistry', 'KS4', 'Quantitative'),
    word('BASE', 'A substance that can accept H+ or make OH-.', 'The opposite of an acid.', 'Chemistry', 'KS3', 'Acids'),
    word('WATER', 'H2O — the usual solvent in school chemistry.', 'A compound of hydrogen and oxygen.', 'Chemistry', 'KS2', 'Materials'),
    word('GAS', 'A state of matter with no fixed shape or volume.', 'Particles move freely and fill a container.', 'Chemistry', 'KS2', 'States'),
  ],
  physics: [
    word('FORCE', 'A push or a pull measured in newtons.', 'It can change motion.', 'Physics', 'KS3', 'Forces'),
    word('MASS', 'The amount of matter in an object, in kilograms.', 'Not the same as weight.', 'Physics', 'KS3', 'Forces'),
    word('WAVE', 'A repeating disturbance that transfers energy.', 'Sound and light both travel as these.', 'Physics', 'KS3', 'Waves'),
    word('LIGHT', 'Visible electromagnetic radiation.', 'It travels in straight lines.', 'Physics', 'KS3', 'Waves'),
    word('SPEED', 'How fast something moves; distance over time.', 'Measured in m/s.', 'Physics', 'KS3', 'Motion'),
    word('WORK', 'Energy transferred when a force moves an object.', 'Force times distance.', 'Physics', 'KS4', 'Energy'),
    word('HEAT', 'Energy transferred because of a temperature difference.', 'It flows from hot to cold.', 'Physics', 'KS3', 'Energy'),
    word('SOUND', 'A longitudinal wave we can hear.', 'It needs a medium to travel.', 'Physics', 'KS3', 'Waves'),
    word('POWER', 'The rate of energy transfer, in watts.', 'Energy divided by time.', 'Physics', 'KS4', 'Energy'),
    word('VOLT', 'The unit of potential difference.', 'Named after Volta.', 'Physics', 'KS4', 'Electricity'),
  ],
};

export const MOCK_GAME_ID = 'wq_demo';
const STORAGE_KEY = 'word-quest.mock-game';

let game: InternalGame | null = readStoredGame();

function readStoredGame(): InternalGame | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as InternalGame : null;
  } catch {
    return null;
  }
}

function persist(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (game) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(game));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

function word(
  term: string,
  definition: string,
  clue: string,
  subject: string,
  keyStage: string,
  unit: string,
): SecretWord {
  return { term, definition, clue, context: { subject, keyStage, unit } };
}

function bankFor(mode: WordQuestMode): SecretWord[] {
  return BANKS[mode] ?? BANKS.fun;
}

function currentWord(state: InternalGame): SecretWord {
  return bankFor(state.mode)[state.roundIndex];
}

function tilesFor(term: string, guessed: string[]): Array<string | null> {
  const known = new Set(guessed);
  return [...term].map((ch) => {
    if (ch === ' ') return ' ';
    return known.has(ch) ? ch : null;
  });
}

function lettersIn(term: string): string[] {
  return [...new Set([...term].filter((ch) => ch !== ' '))];
}

function isWon(term: string, guessed: string[]): boolean {
  const known = new Set(guessed);
  return lettersIn(term).every((ch) => known.has(ch));
}

function correctLetters(term: string, guessed: string[]): string[] {
  const needed = new Set(lettersIn(term));
  return guessed.filter((ch) => needed.has(ch));
}

export function toPublic(state: InternalGame): PublicGame {
  const secret = currentWord(state);
  const complete = state.status === 'complete';
  const roundEnd = state.status === 'round_end';
  const words = bankFor(state.mode).map((item, index) => ({
    term: item.term,
    definition: item.definition,
    won: state.wins[index] ?? false,
  }));
  return {
    id: state.id,
    mode: state.mode,
    difficulty: state.difficulty,
    status: state.status,
    round: state.roundIndex + 1,
    totalRounds: TOTAL_ROUNDS,
    context: secret.context,
    clue: secret.clue,
    tiles: tilesFor(secret.term, roundEnd || complete ? lettersIn(secret.term) : state.guessed),
    guessed: state.guessed,
    correctLetters: correctLetters(secret.term, state.guessed),
    hintsLeft: state.hintsLeft,
    attemptsLeft: state.attemptsLeft,
    attemptsMax: ATTEMPTS_MAX,
    xp: state.xp,
    roundResult: roundEnd ? state.roundResult : null,
    summary: complete
      ? {
          score: state.wins.filter(Boolean).length,
          total: TOTAL_ROUNDS,
          xpEarned: state.xp,
          streak: streakFrom(state.wins),
          words: words.map(({ term, definition }) => ({ term, definition })),
        }
      : null,
  };
}

function streakFrom(wins: boolean[]): number {
  let streak = 0;
  for (let i = wins.length - 1; i >= 0; i -= 1) {
    if (!wins[i]) break;
    streak += 1;
  }
  return streak;
}

function startRound(state: InternalGame, index: number): InternalGame {
  return {
    ...state,
    roundIndex: index,
    guessed: [],
    hintsLeft: HINTS_PER_ROUND,
    attemptsLeft: ATTEMPTS_MAX,
    usedHintThisRound: false,
    status: 'playing',
    roundResult: null,
  };
}

function finishRound(state: InternalGame, won: boolean): InternalGame {
  const secret = currentWord(state);
  const xpEarned = won ? XP_CORRECT + (state.usedHintThisRound ? 0 : XP_NO_HINT_BONUS) : 0;
  const wins = [...state.wins];
  wins[state.roundIndex] = won;
  return {
    ...state,
    guessed: lettersIn(secret.term),
    status: 'round_end',
    xp: state.xp + xpEarned,
    wins,
    roundResult: {
      term: secret.term,
      definition: secret.definition,
      xpEarned,
      won,
    },
  };
}

export function resetWordQuestMocks(): void {
  game = null;
  persist();
}

export function completeMockGame(): PublicGame {
  startMockGame('fun', 'medium');
  if (!game) {
    throw new Error('Game was not created');
  }
  game = {
    ...game,
    roundIndex: TOTAL_ROUNDS - 1,
    status: 'complete',
    xp: TOTAL_ROUNDS * (XP_CORRECT + XP_NO_HINT_BONUS),
    wins: Array.from({ length: TOTAL_ROUNDS }, () => true),
    guessed: lettersIn(currentWord({ ...game, roundIndex: TOTAL_ROUNDS - 1 }).term),
    roundResult: null,
  };
  persist();
  return toPublic(game);
}

export function startMockGame(mode: WordQuestMode = 'fun', difficulty: WordQuestDifficulty = 'medium'): PublicGame {
  game = startRound({
    id: MOCK_GAME_ID,
    mode: BANKS[mode] ? mode : 'fun',
    difficulty,
    roundIndex: 0,
    guessed: [],
    hintsLeft: HINTS_PER_ROUND,
    attemptsLeft: ATTEMPTS_MAX,
    usedHintThisRound: false,
    xp: 0,
    wins: Array.from({ length: TOTAL_ROUNDS }, () => false),
    status: 'playing',
    roundResult: null,
  }, 0);
  persist();
  return toPublic(game);
}

export function getMockGame(id: string): PublicGame | null {
  if (!game || game.id !== id) return null;
  return toPublic(game);
}

export function guessMock(id: string, raw: string): PublicGame | null {
  if (!game || game.id !== id || game.status !== 'playing') {
    return game && game.id === id ? toPublic(game) : null;
  }
  const letter = raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1);
  if (!letter || game.guessed.includes(letter)) {
    return toPublic(game);
  }
  const secret = currentWord(game);
  const guessed = [...game.guessed, letter];
  const hit = lettersIn(secret.term).includes(letter);
  let next: InternalGame = { ...game, guessed };
  if (!hit) {
    next = { ...next, attemptsLeft: game.attemptsLeft - 1 };
  }
  if (isWon(secret.term, guessed)) {
    next = finishRound(next, true);
  } else if (next.attemptsLeft <= 0) {
    next = finishRound(next, false);
  }
  game = next;
  persist();
  return toPublic(game);
}

export function hintMock(id: string): PublicGame | null {
  if (!game || game.id !== id || game.status !== 'playing' || game.hintsLeft <= 0) {
    return game && game.id === id ? toPublic(game) : null;
  }
  const secret = currentWord(game);
  const missing = lettersIn(secret.term).find((ch) => !game!.guessed.includes(ch));
  if (!missing) return toPublic(game);
  game = { ...game, hintsLeft: game.hintsLeft - 1, usedHintThisRound: true };
  persist();
  return guessMock(id, missing);
}

export function nextMock(id: string): PublicGame | null {
  if (!game || game.id !== id || game.status !== 'round_end') {
    return game && game.id === id ? toPublic(game) : null;
  }
  const upcoming = game.roundIndex + 1;
  game = upcoming >= TOTAL_ROUNDS
    ? { ...game, status: 'complete' }
    : startRound(game, upcoming);
  persist();
  return toPublic(game);
}

export function hasAnswerLeak(payload: PublicGame): boolean {
  if (payload.status !== 'playing') return false;
  const packed = JSON.stringify(payload);
  const secret = bankFor(payload.mode)[payload.round - 1];
  return packed.includes(secret.term);
}
