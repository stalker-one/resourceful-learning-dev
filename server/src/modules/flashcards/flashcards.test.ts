/**
 * Smart Flashcards, server side (#129).
 *
 * What is worth protecting here is not the happy path — it is that a learner's progress belongs
 * to them, that a card they missed comes back, and that a crafted body cannot write progress
 * against cards that are not in the deck.
 */

import request from 'supertest';
import jwt from 'jsonwebtoken';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { hubIds } from './service.js';
import { loadConfig } from '../../core/config/index.js';
import { LearningActivity } from '../../core/learningProfile/index.js';
import Flashcard from '../../legacy/models/Flashcard.js';
import FlashcardDeck from '../../legacy/models/FlashcardDeck.js';
import User from '../../legacy/models/User.js';
import { flashcardsModule } from './index.js';
import { FlashcardProgress, nextDue } from './model.js';

let app: ReturnType<typeof createApp>;
let learner: { id: string; cookie: string };
let other: { id: string; cookie: string };
let deckId: string;
let cardIds: string[];

async function signIn(email: string): Promise<{ id: string; cookie: string }> {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email,
    role: 'student',
    hasActiveSubscription: true,
    subscriptionPlan: 'full-access',
  });
  const token = jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string);
  return { id: user._id.toString(), cookie: `student_token=${token}` };
}

beforeAll(async () => {
  process.env.FEATURES_ENABLED = 'flashcards';
  const config = loadConfig({ ...process.env, FEATURES_ENABLED: 'flashcards' });
  app = createApp({ config, modules: [flashcardsModule], engine: null });
  learner = await signIn('cards@flash.test');
  other = await signIn('nosy@flash.test');
});

beforeEach(async () => {
  await Promise.all([
    FlashcardDeck.deleteMany({}),
    Flashcard.deleteMany({}),
    FlashcardProgress.deleteMany({}),
    LearningActivity.deleteMany({}),
  ]);
  const deck = await FlashcardDeck.create({
    title: 'Fractions',
    subject: 'maths',
    unit: 'Number',
    isPublic: true,
  });
  deckId = deck._id.toString();
  const cards = await Flashcard.insertMany([
    { deckId: deck._id, question: 'Half of 10?', answer: '5' },
    { deckId: deck._id, question: 'A quarter of 8?', answer: '2' },
    { deckId: deck._id, question: 'Two thirds of 9?', answer: '6' },
  ]);
  cardIds = cards.map((c) => c._id.toString());
});

afterEach(async () => {
  delete process.env.FEATURES_ENABLED;
  process.env.FEATURES_ENABLED = 'flashcards';
});

describe('the decks on offer', () => {
  it('lists public decks with their card count, and hides drafts', async () => {
    await FlashcardDeck.create({ title: 'Not ready', subject: 'maths', isPublic: false });
    // A deck with no cards is somebody's unfinished draft, not a study option.
    await FlashcardDeck.create({ title: 'Empty', subject: 'maths', isPublic: true });

    const res = await request(app).get('/api/flashcards/decks').set('Cookie', learner.cookie);

    expect(res.status).toBe(200);
    expect(res.body.decks).toHaveLength(1);
    expect(res.body.decks[0]).toMatchObject({ title: 'Fractions', cards: 3, known: 0, due: 3 });
  });

  it('counts a card nobody has seen as due, because it is the first thing to show', async () => {
    const res = await request(app).get('/api/flashcards/decks').set('Cookie', learner.cookie);
    expect(res.body.decks[0].due).toBe(3);
  });

  it('refuses a stranger', async () => {
    expect((await request(app).get('/api/flashcards/decks')).status).toBe(401);
  });
});

describe('studying a deck', () => {
  it('puts the cards that need work first', async () => {
    // One known three times (far from due), one missed (due now), one never seen (due now).
    await FlashcardProgress.create({
      userId: learner.id,
      deckId,
      cardId: cardIds[0],
      streak: 3,
      lastKnown: true,
      dueAt: new Date(Date.now() + 4 * 86_400_000),
    });
    await FlashcardProgress.create({
      userId: learner.id,
      deckId,
      cardId: cardIds[1],
      streak: 0,
      lastKnown: false,
      dueAt: new Date(Date.now() - 1000),
    });

    const res = await request(app)
      .get(`/api/flashcards/decks/${deckId}`)
      .set('Cookie', learner.cookie);

    expect(res.status).toBe(200);
    const order = res.body.cards.map((c: { id: string }) => c.id);
    expect(order[2]).toBe(cardIds[0]);
    expect(res.body.cards[0].due).toBe(true);
    expect(res.body.cards[2].due).toBe(false);
  });

  it('sends the answer with the card — they are about to turn it over', async () => {
    const res = await request(app)
      .get(`/api/flashcards/decks/${deckId}`)
      .set('Cookie', learner.cookie);
    expect(res.body.cards.every((c: { answer: string }) => c.answer.length > 0)).toBe(true);
  });

  it('does not exist for a deck that is not public', async () => {
    const hidden = await FlashcardDeck.create({ title: 'Hidden', isPublic: false });
    const res = await request(app)
      .get(`/api/flashcards/decks/${hidden._id.toString()}`)
      .set('Cookie', learner.cookie);
    expect(res.status).toBe(404);
  });
});

describe('recording a sitting', () => {
  it('brings a missed card back now and pushes a known one away', async () => {
    const res = await request(app)
      .post(`/api/flashcards/decks/${deckId}/review`)
      .set('Cookie', learner.cookie)
      .send({
        results: [
          { cardId: cardIds[0], known: true },
          { cardId: cardIds[1], known: false },
        ],
        minutes: 4,
      });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ reviewed: 2, known: 1, xp: 1 });

    const rows = await FlashcardProgress.find({ userId: learner.id }).lean();
    const known = rows.find((r) => r.cardId === cardIds[0]);
    const missed = rows.find((r) => r.cardId === cardIds[1]);

    expect(known?.streak).toBe(1);
    expect(known?.knownCount).toBe(1);
    expect(new Date(known!.dueAt).getTime()).toBeGreaterThan(Date.now());

    // The behaviour people expect of a flashcard: get it wrong, see it again.
    expect(missed?.streak).toBe(0);
    expect(missed?.unknownCount).toBe(1);
    expect(new Date(missed!.dueAt).getTime()).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it('resets the streak on a miss rather than letting it coast', async () => {
    await FlashcardProgress.create({
      userId: learner.id,
      deckId,
      cardId: cardIds[0],
      streak: 4,
      lastKnown: true,
      dueAt: new Date(),
    });

    await request(app)
      .post(`/api/flashcards/decks/${deckId}/review`)
      .set('Cookie', learner.cookie)
      .send({ results: [{ cardId: cardIds[0], known: false }] });

    const row = await FlashcardProgress.findOne({ userId: learner.id, cardId: cardIds[0] }).lean();
    expect(row?.streak).toBe(0);
  });

  it('ignores cards that are not in the deck', async () => {
    const elsewhere = await FlashcardDeck.create({ title: 'Other', isPublic: true });
    const stray = await Flashcard.create({ deckId: elsewhere._id, question: 'q', answer: 'a' });

    const res = await request(app)
      .post(`/api/flashcards/decks/${deckId}/review`)
      .set('Cookie', learner.cookie)
      .send({
        results: [
          { cardId: cardIds[0], known: true },
          { cardId: stray._id.toString(), known: true },
        ],
      });

    // The real one is recorded; the stray is dropped rather than quietly writing progress
    // against a card in somebody else's deck.
    expect(res.body.reviewed).toBe(1);
    expect(await FlashcardProgress.countDocuments({ cardId: stray._id.toString() })).toBe(0);
  });

  it('writes the sitting to the learning profile', async () => {
    await request(app)
      .post(`/api/flashcards/decks/${deckId}/review`)
      .set('Cookie', learner.cookie)
      .send({ results: [{ cardId: cardIds[0], known: true }], minutes: 6 });

    // The write is detached on purpose — they did the work, and the activity feed is a record of
    // it rather than a condition of it — so the response can land before the row does. Polling is
    // what "eventually, and never blocking the review" actually means.
    //
    // Five seconds, not `waitFor`'s default one: on a loaded CI box a detached Mongo write can
    // take longer than a second, and a deadline that only holds on an idle machine is a flake
    // rather than a test.
    //
    // Looked for by its minutes, not as "the flashcards row". An earlier test's own detached write
    // (no minutes, so 0) can land after `beforeEach` has cleared the table, and on a busy runner it
    // did: `findOne` kept returning that row and this test failed although its own write was fine
    // (#1178).
    await vi.waitFor(
      async () => {
        const activity = await LearningActivity.findOne({
          userId: learner.id,
          feature: 'flashcards',
          minutes: 6,
        }).lean();
        expect(activity).toMatchObject({ kind: 'flashcards.reviewed', minutes: 6 });
      },
      { timeout: 5000, interval: 50 },
    );
  });
});

describe('whose progress it is', () => {
  it('keeps one learner out of the next one\'s cards', async () => {
    await request(app)
      .post(`/api/flashcards/decks/${deckId}/review`)
      .set('Cookie', learner.cookie)
      .send({ results: [{ cardId: cardIds[0], known: true }] });

    const theirs = await request(app)
      .get('/api/flashcards/progress')
      .set('Cookie', other.cookie);

    expect(theirs.body).toMatchObject({ seen: 0, known: 0 });
  });

  it('summarises what is waiting', async () => {
    await request(app)
      .post(`/api/flashcards/decks/${deckId}/review`)
      .set('Cookie', learner.cookie)
      .send({
        results: [
          { cardId: cardIds[0], known: true },
          { cardId: cardIds[1], known: false },
        ],
      });

    const res = await request(app).get('/api/flashcards/progress').set('Cookie', learner.cookie);
    expect(res.body).toMatchObject({ seen: 2, known: 1, due: 1 });
  });
});

describe('when a card comes round again', () => {
  it('doubles the wait with each one in a row, and caps it', () => {
    const from = new Date('2026-01-01T00:00:00Z');
    const days = (streak: number) =>
      Math.round((nextDue(streak, from).getTime() - from.getTime()) / 86_400_000);

    expect(days(0)).toBe(0);
    expect(days(1)).toBe(1);
    expect(days(2)).toBe(2);
    expect(days(3)).toBe(4);
    expect(days(4)).toBe(8);
    // Capped at a fortnight: a learner revising for next week's test is not served by an
    // interval they will never reach.
    expect(days(5)).toBe(14);
    expect(days(12)).toBe(14);
  });
});

/*
 * Which hub id a deck key carries (#1040).
 *
 * A whole-unit deck is keyed `hub:u<unitId>:<year>`, and before this `Number('u12')` was NaN —
 * so every unit deck reached the engine with no id at all and could never be served from the
 * seeded pool, however much of it the seeder had written.
 */
describe('hubIds (#1040)', () => {
  it('reads a topic deck key as a topic id', () => {
    expect(hubIds('hub:412:Year 4')).toEqual({ topicId: 412 });
  });

  it('reads a whole-unit deck key as a unit id', () => {
    expect(hubIds('hub:u88:Year 4')).toEqual({ unitId: 88 });
  });

  it('sends neither for a deck that has no hub id behind it', () => {
    // An admin-published deck, or a legacy key. Sending a nonsense id would have the engine
    // serving some unrelated topic's pool.
    expect(hubIds('local-deck')).toEqual({});
    expect(hubIds('hub::Year 4')).toEqual({});
  });
});
