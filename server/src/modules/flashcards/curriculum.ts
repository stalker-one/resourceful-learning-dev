/**
 * The curriculum these cards are written for (#129, #937).
 *
 * **The Resource Hub mirror**, like every other new tool (`CLAUDE.md` rule 10): the picker is the
 * shared `CurriculumPicker` over `/api/curriculum/*`, so Flashcards lists the same years, subjects
 * and topics as Worksheet Builder, Test Me and Revision Roulette.
 *
 * The browser sends the hub topic id and the key stage and year it was picked under. The names
 * the engine writes against are looked up here, from the mirror, rather than trusted from the
 * browser: a renamed unit should change the cards, not be remembered wrong.
 */

import type { Cache } from '../../core/cache/index.js';
import type { EngineGateway, EngineUserContext } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';

export type DeckLabels = {
  keyStage: string;
  yearGroup: string;
  subject: string;
  unit: string;
  topic: string;
};

/** Where the learner is in the hub curriculum, as the picker hands it over. */
export type HubPosition = {
  topicId: number;
  keyStage: string;
  yearGroup?: string;
};

/** A hub topic, placed: the names, the subject (for the plan check) and the deck's key. */
export type PlacedTopic = {
  labels: DeckLabels;
  subjectId: number;
  /** The stored deck's `topicId`. See `deckTopicKey`. */
  deckTopicId: string;
};

type EngineTopicDetail = {
  id: number;
  name: string;
  unit?: { name?: string };
  subject?: { id?: number; name?: string };
  availableIn?: Array<{ keyStage: string; yearGroup: string }>;
};

type EngineKeyStage = {
  code: string;
  name: string;
  yearGroups?: Array<{ code: string; name: string }>;
};

export type CurriculumDeps = {
  engine: EngineGateway | null;
  cache: Cache;
  user?: EngineUserContext;
};

/** The mirror only changes when a sync runs; the curriculum proxy caches for the same time. */
const KEY_STAGES_TTL_S = 300;

async function keyStages({ engine, cache, user }: CurriculumDeps): Promise<EngineKeyStage[]> {
  const key = 'flashcards:hub-key-stages';
  const cached = await cache.get<EngineKeyStage[]>(key).catch(() => undefined);
  if (cached) return cached;
  if (!engine) return [];
  const stages = await engine.get<EngineKeyStage[]>('/curriculum/keystages', { user });
  await cache.set(key, stages, KEY_STAGES_TTL_S).catch(() => undefined);
  return stages;
}

/**
 * The stored deck's key for a hub topic in one year group.
 *
 * Prefixed, so it can never collide with the Content Manager ObjectIds that decks made before
 * #937 are filed under (those stay studyable). And per year, because a hub topic can be taught in
 * more than one: the deck's labels include the year, and a deck keyed on the topic alone would
 * throw its cards away every time a learner from the other year asked for it.
 */
export function deckTopicKey(topicId: number | string, yearGroup: string): string {
  return `hub:${topicId}:${yearGroup}`;
}

/**
 * Place a hub topic: its names from the mirror, checked against the year it was picked under.
 *
 * Returns null when the mirror has no such topic. Throws a 400 when the topic is not taught in
 * the key stage or year the browser says, rather than writing cards pitched at the wrong age.
 */
export async function placeTopic(
  position: HubPosition,
  deps: CurriculumDeps,
): Promise<PlacedTopic | null> {
  if (!deps.engine) {
    throw new AppError('DECK_NOT_READY', 503, 'We could not write those cards just now. Please try again.');
  }

  let topic: EngineTopicDetail;
  try {
    topic = await deps.engine.get<EngineTopicDetail>(`/curriculum/topics/${position.topicId}`, {
      user: deps.user,
    });
  } catch (error: unknown) {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  }

  // Where it is taught. An empty list means the mirror does not say, so the picker's word stands.
  const taught = (topic.availableIn ?? []).filter((row) => row.keyStage === position.keyStage);
  if (topic.availableIn?.length && !taught.length) {
    throw AppError.badRequest('TOPIC_NOT_IN_YEAR', 'That topic is not taught in this key stage', {
      keyStage: position.keyStage,
    });
  }
  const yearCode = position.yearGroup || taught[0]?.yearGroup || '';
  if (position.yearGroup && taught.length && !taught.some((row) => row.yearGroup === yearCode)) {
    throw AppError.badRequest('TOPIC_NOT_IN_YEAR', 'That topic is not taught in this year group', {
      keyStage: position.keyStage,
      yearGroup: position.yearGroup,
    });
  }

  const stage = (await keyStages(deps)).find((row) => row.code === position.keyStage);
  const year = stage?.yearGroups?.find((row) => row.code === yearCode);

  return {
    labels: {
      // Cards pitched at the wrong key stage are the one mistake a learner notices immediately,
      // so the stage falls back to its code rather than to nothing.
      keyStage: String(stage?.name || position.keyStage).trim(),
      yearGroup: String(year?.name || yearCode).trim(),
      subject: String(topic.subject?.name || '').trim() || 'General',
      unit: String(topic.unit?.name || '').trim(),
      topic: String(topic.name || '').trim(),
    },
    subjectId: Number(topic.subject?.id),
    deckTopicId: deckTopicKey(position.topicId, yearCode),
  };
}

/** A unit, for a deck written across the whole of it (#1020). */
type EngineUnitDetail = {
  id: number;
  name?: string;
  subject?: { id?: number; name?: string };
  availableIn?: { keyStage?: string; yearGroup?: string }[];
};

/**
 * Where a unit sits, for a deck that covers all of it rather than one topic inside it (#1020).
 *
 * The same checks `placeTopic` makes, for the same reason: the browser sends an id, the names
 * come from the mirror, and a unit that is not taught in the key stage the learner picked is a
 * refusal rather than a deck pitched two years wrong.
 *
 * `labels.topic` is deliberately empty. That is what tells the engine to write across the unit.
 */
export async function placeUnit(
  position: { unitId: number; keyStage: string; yearGroup?: string },
  deps: CurriculumDeps,
): Promise<PlacedTopic | null> {
  if (!deps.engine) {
    throw new AppError('DECK_NOT_READY', 503, 'We could not write those cards just now. Please try again.');
  }

  let unit: EngineUnitDetail;
  try {
    unit = await deps.engine.get<EngineUnitDetail>(`/curriculum/units/${position.unitId}`, {
      user: deps.user,
    });
  } catch (error: unknown) {
    if (error instanceof AppError && error.status === 404) return null;
    throw error;
  }

  const taught = (unit.availableIn ?? []).filter((row) => row.keyStage === position.keyStage);
  if (unit.availableIn?.length && !taught.length) {
    throw AppError.badRequest('TOPIC_NOT_IN_YEAR', 'That unit is not taught in this key stage', {
      keyStage: position.keyStage,
    });
  }
  const yearCode = position.yearGroup || taught[0]?.yearGroup || '';
  if (position.yearGroup && taught.length && !taught.some((row) => row.yearGroup === yearCode)) {
    throw AppError.badRequest('TOPIC_NOT_IN_YEAR', 'That unit is not taught in this year group', {
      keyStage: position.keyStage,
      yearGroup: position.yearGroup,
    });
  }

  const stage = (await keyStages(deps)).find((row) => row.code === position.keyStage);
  const year = stage?.yearGroups?.find((row) => row.code === yearCode);

  return {
    labels: {
      keyStage: String(stage?.name || position.keyStage).trim(),
      yearGroup: String(year?.name || yearCode).trim(),
      subject: String(unit.subject?.name || '').trim() || 'General',
      unit: String(unit.name || '').trim(),
      topic: '',
    },
    subjectId: Number(unit.subject?.id),
    // `u` keeps a whole-unit deck from colliding with a topic that happens to share the number.
    deckTopicId: deckTopicKey(`u${position.unitId}`, yearCode),
  };
}

/** What a deck is filed under, so two decks on the same topic do not collide. */
export function labelsKey(labels: DeckLabels): string {
  return [labels.keyStage, labels.yearGroup, labels.subject, labels.unit, labels.topic]
    .map((part) => part.toLowerCase())
    .join('|');
}
