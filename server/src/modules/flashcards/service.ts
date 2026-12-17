/**
 * Turning a curriculum topic into a deck of cards (#129).
 *
 * The same shape as the Skill Quest quiz pool, for the same reasons: generation is the expensive
 * part, a deck is worth sharing between learners on the same topic, and the first learner on a
 * cold topic should not wait for a deck twice the size of the one they asked for.
 *
 * The curriculum is the Resource Hub mirror's (#937). The engine is sent the **names**, looked up
 * from the mirror in `curriculum.ts`, so the prompt reads the same words the learner picked.
 */

import type { EngineGateway, EngineUserContext } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { storeCover } from '../../core/covers/index.js';
import { labelsKey, type DeckLabels } from './curriculum.js';
import { DECK_TARGET, GeneratedDeck, type GeneratedCardAttrs } from './model.js';
import { isAnswerable, usableVisual } from '../../core/visuals/index.js';

/** Must match `prompts.VERSION` in `engine/app/tools/flashcards`. */
export const PROMPT_VERSION = 'flashcards.topic@2';

/** How many the engine is asked for when the deck is cold. Enough to study, not a long wait. */
export const COLD_BATCH = 12;

export type Band = 'foundation' | 'mixed' | 'higher';
export type Style = 'mixed' | 'definitions' | 'recall' | 'formulae' | 'vocabulary';

export type EngineCard = {
  id: string;
  front: string;
  back: string;
  hint?: string;
  /** The explanation under the answer (#1037), as bullets. Absent from anything older. */
  detail?: string[];
  /** A single emoji picturing the answer (#1037). */
  icon?: string;
  difficulty?: string;
  visual?: unknown;
};

export type EngineDeck = {
  title: string;
  cards: EngineCard[];
  /** The engine's name for this topic's generated cover (#994). */
  coverKey?: string;
  kept: number;
  promptVersion: string;
};

export type GenerateDeps = {
  engine: EngineGateway | null;
  user: EngineUserContext;
  /** How a top-up that outlives the request is run; a test swaps it for something awaitable. */
  background?: (work: () => Promise<void>) => void;
};

function detach(work: () => Promise<void>): void {
  void work().catch((err: unknown) => {
    logger.warn(
      { reason: err instanceof Error ? err.message : String(err) },
      'flashcard deck top-up failed',
    );
  });
}

let backgroundRunner: (work: () => Promise<void>) => void = detach;

/** Replace how detached work is run. **Tests only** — see the quiz module for why. */
export function setBackgroundRunner(runner: (work: () => Promise<void>) => void): void {
  backgroundRunner = runner;
}

/**
 * One card, as it is stored.
 *
 * Returns null for a card we would not show: the engine checks all of this before answering, and
 * checking again is cheap against the cost of a learner revising from a card whose front asks
 * them to count something that was never drawn.
 */
/**
 * Answer tiles, checked again on the way in (#1022).
 *
 * The engine drops a malformed set, and so does this: a card arriving with two right answers, or
 * none, loses its tiles and becomes an ordinary card you turn over. That is a worse card, not a
 * broken one, which is the right way for this to fail — the deck still works.
 */
function tiles(raw: unknown): GeneratedCardAttrs['options'] {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 4) return undefined;

  const options = raw
    .map((option) => {
      const row = option as { label?: unknown; correct?: unknown; icon?: unknown; visual?: unknown };
      const label = String(row.label ?? '').trim();
      if (!label) return null;
      return {
        label,
        correct: row.correct === true,
        // One emoji, not a sentence: a tile is a picture and a word, and anything longer is the
        // model having misunderstood the field.
        icon: [...String(row.icon ?? '').trim()].slice(0, 2).join(''),
        visual: usableVisual(row.visual),
      };
    })
    .filter((option): option is NonNullable<typeof option> => option !== null);

  if (options.length !== raw.length) return undefined;
  if (options.filter((option) => option.correct).length !== 1) return undefined;
  return options;
}

export function stored(card: EngineCard): GeneratedCardAttrs | null {
  const front = String(card.front || '').trim();
  const back = String(card.back || '').trim();
  if (!front || !back) return null;

  const visual = usableVisual(card.visual);
  if (!isAnswerable({ text: front, visual })) return null;

  const options = tiles((card as { options?: unknown }).options);

  return {
    cardId: String(card.id),
    front,
    back,
    hint: String(card.hint || ''),
    // Defensive: the engine sends an array, but a card that reached us any other way must not
    // put a bare string into a field the client will call `.map` on.
    detail: Array.isArray(card.detail) ? card.detail.map((line) => String(line)) : [],
    icon: String(card.icon || ''),
    difficulty: String(card.difficulty || 'foundation'),
    visual,
    ...(options ? { options } : {}),
  };
}

const notReady = () =>
  new AppError('DECK_NOT_READY', 503, 'We could not write those cards just now. Please try again.');

/**
 * The hub id to send the engine, and which of its two id spaces it belongs to (#1040).
 *
 * Deck keys are `hub:<topicId>:<year>` for a topic and `hub:u<unitId>:<year>` for a whole unit.
 * Anything else — an admin deck, a legacy key — has no hub id and sends neither.
 */
export function hubIds(deckKey: string): { topicId?: number; unitId?: number } {
  const head = deckKey.replace(/^hub:/, '').split(':')[0] ?? '';
  if (/^u\d+$/.test(head)) return { unitId: Number(head.slice(1)) };
  const topic = Number(head);
  return Number.isFinite(topic) && topic > 0 ? { topicId: topic } : {};
}

function where(topicId: string, band: Band, style: Style) {
  return { topicId, band, style, promptVersion: PROMPT_VERSION };
}

/**
 * One pre-built deck on the shelf, as the browser shows it.
 *
 * Not a deck: no cards, no progress, no Mongo document. It is a topic that already has a pool
 * waiting, which becomes a real deck the moment somebody opens it (#1009).
 */
export type ShelfDeck = {
  topicId: number;
  keyStage: string;
  yearGroup: string;
  subject: string;
  unit: string;
  topic: string;
  cards: number;
  titleImage?: string | null;
};

type EngineCatalogue = {
  decks?: {
    topicId?: number;
    keyStage?: string;
    yearGroup?: string;
    subject?: string;
    unit?: string;
    topic?: string;
    cards?: number;
    coverKey?: string | null;
  }[];
};

/**
 * The decks already written and waiting, for the Explore shelf (#1009).
 *
 * The pool is the engine's, so this is a read through to it rather than a second copy here. Each
 * one's cover travels the same way a generated deck's does: a key comes back, `storeCover` fetches
 * it once into the uploads volume, and every later browse finds it already stored.
 *
 * Never throws. An engine that is down, or a pool that is empty, is an Explore section with
 * nothing in it — the learner's own decks above it are unaffected.
 */
export async function shelf(
  engine: EngineGateway | null,
  user: EngineUserContext,
  filters: { keyStage?: string; yearGroup?: string; subject?: string; limit?: number },
): Promise<ShelfDeck[]> {
  if (!engine) return [];

  try {
    const query = new URLSearchParams();
    if (filters.keyStage) query.set('keyStage', filters.keyStage);
    if (filters.yearGroup) query.set('yearGroup', filters.yearGroup);
    if (filters.subject) query.set('subject', filters.subject);
    query.set('limit', String(filters.limit ?? 24));

    const page = await engine.get<EngineCatalogue>(
      `/tools/flashcards/catalogue?${query.toString()}`,
      { user },
    );

    const decks = page?.decks ?? [];
    return await Promise.all(
      decks
        .filter((deck) => typeof deck.topicId === 'number')
        .map(async (deck) => ({
          topicId: deck.topicId as number,
          keyStage: deck.keyStage ?? '',
          yearGroup: deck.yearGroup ?? '',
          subject: deck.subject ?? '',
          unit: deck.unit ?? '',
          topic: deck.topic ?? '',
          cards: deck.cards ?? 0,
          titleImage: await storeCover(engine, deck.coverKey),
        })),
    );
  } catch (err) {
    logger.warn({ err }, 'the flashcard shelf could not be read; showing none');
    return [];
  }
}

/** The engine call, folded into the deck. Returns the deck's cards afterwards. */
async function generateInto(
  topicId: string,
  labels: DeckLabels,
  band: Band,
  style: Style,
  count: number,
  deps: GenerateDeps,
): Promise<GeneratedCardAttrs[]> {
  const { engine, user } = deps;
  if (!engine) throw notReady();

  const key = where(topicId, band, style);
  const existing = (await GeneratedDeck.findOne(key).lean()) as {
    cards?: GeneratedCardAttrs[];
  } | null;
  const have = existing?.cards ?? [];

  const deck = await engine.post<EngineDeck>('/tools/flashcards/generate', {
    body: {
      labels,
      // The hub id, so the engine can serve a seeded pool for this deck (#1002, #1040). The
      // engine still writes against the *names*; the id is only how a pool is filed.
      //
      // A whole-unit deck is keyed `hub:u<unitId>:<year>` and has to go to the engine as a
      // unit id, not a topic id: the hub numbers units and topics in separate tables, and
      // until #1040 `Number('u12')` was NaN, so every unit deck reached the engine with no id
      // at all and could never be served from the pool.
      ...hubIds(topicId),
      count,
      difficulty: band,
      style,
      // So a top-up writes different cards rather than the same ones again.
      avoid: have.map((card) => card.front).slice(0, 80),
    },
    user,
  });

  const fresh = (deck.cards ?? []).map(stored).filter((card): card is GeneratedCardAttrs => !!card);
  if (!fresh.length && !have.length) throw notReady();

  // The picture this deck is recognised by in the grid (#994). The same one a worksheet on this
  // topic gets — one key, one generation, two tools. `storeCover` never throws; a deck without a
  // cover keeps the drawn motif.
  const titleImage = await storeCover(engine, deck.coverKey);

  const known = new Set(have.map((card) => card.front.toLowerCase()));
  const added = fresh.filter((card) => !known.has(card.front.toLowerCase()));

  // A single atomic update rather than hydrate-mutate-save: two learners can open a cold topic at
  // the same moment, and the background top-up runs while other requests touch the same row.
  await GeneratedDeck.updateOne(
    key,
    {
      $push: { cards: { $each: added, $slice: DECK_TARGET } },
      $set: {
        lastGeneratedAt: new Date(),
        ...(titleImage ? { titleImage } : {}),
        title: deck.title || labels.topic,
        labelsKey: labelsKey(labels),
        keyStage: labels.keyStage,
        yearGroup: labels.yearGroup,
        subject: labels.subject,
        unit: labels.unit,
        topic: labels.topic,
      },
    },
    { upsert: true },
  );

  const after = (await GeneratedDeck.findOne(key).lean()) as {
    cards?: GeneratedCardAttrs[];
  } | null;
  return after?.cards ?? [];
}

/**
 * The deck for this topic, generating it if we have none.
 *
 * A cold topic generates once, synchronously, because the learner is waiting and has nothing to
 * study until it lands. A deck that is merely thin is served as it is and topped up behind them —
 * the cards they are about to turn over are already good, and a second engine call they have to
 * wait through buys them nothing they can see.
 */
export async function ensureDeck(
  topicId: string,
  labels: DeckLabels,
  band: Band,
  style: Style,
  want: number,
  deps: GenerateDeps,
): Promise<{ id: string; cards: GeneratedCardAttrs[]; generated: boolean }> {
  const key = where(topicId, band, style);
  const row = (await GeneratedDeck.findOne(key).lean()) as {
    _id: unknown;
    labelsKey?: string;
    cards?: GeneratedCardAttrs[];
  } | null;

  // The topic was renamed or moved under us; its cards are about somewhere else now.
  if (row && row.labelsKey && row.labelsKey !== labelsKey(labels)) {
    await GeneratedDeck.updateOne(key, { $set: { cards: [], labelsKey: labelsKey(labels) } });
  }
  const stale = Boolean(row?.labelsKey && row.labelsKey !== labelsKey(labels));
  let cards = stale ? [] : (row?.cards ?? []).filter(isAnswerableCard);
  let generated = false;

  if (cards.length < want) {
    cards = await generateInto(topicId, labels, band, style, Math.max(want, COLD_BATCH), deps);
    generated = true;
  } else if (cards.length < DECK_TARGET) {
    const runner = deps.background ?? backgroundRunner;
    runner(async () => {
      await generateInto(topicId, labels, band, style, COLD_BATCH, deps);
    });
  }

  const after = (await GeneratedDeck.findOne(key).lean()) as { _id: unknown } | null;
  if (!after) throw notReady();
  return { id: String(after._id), cards: cards.filter(isAnswerableCard), generated };
}

function isAnswerableCard(card: GeneratedCardAttrs): boolean {
  return isAnswerable({ text: card.front, visual: card.visual });
}
