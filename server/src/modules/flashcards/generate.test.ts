/**
 * Writing a deck for a curriculum position (#129).
 *
 * The tool's first cut served only hand-entered decks, and then grew a screen for typing your
 * own — a worse version of what Worksheet Builder and Test Me already do well. These tests are
 * about the version that replaced it: the learner picks their place in the curriculum and the
 * engine writes the cards.
 *
 * What is worth protecting is not that a deck comes back. It is that the topic is a **Resource
 * Hub** topic, placed by the mirror (#937), and the engine is sent its names; that the deck is
 * **shared**, so the second learner on a topic waits for nothing; that a card promising a picture
 * it has not got never reaches anybody; and that a top-up writes different cards.
 */

import request from 'supertest';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import { createMemoryCache } from '../../core/cache/index.js';
import User from '../../legacy/models/User.js';
import { FakeEngine } from '../../test/fakeEngine.js';
import { flashcardsModule } from './index.js';
import { FlashcardProgress, GeneratedDeck } from './model.js';
import { setBackgroundRunner } from './service.js';

const SECRET = 'flashcards-test-secret';
const GENERATE = '/tools/flashcards/generate';
const DECKS = '/api/flashcards/decks';

let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let learner: { id: string; cookie: string };
let other: { id: string; cookie: string };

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

/** What the engine answers with: cards that are complete in words, so nothing is dropped. */
function engineCard(n: number) {
  return {
    id: `fc-${n}`,
    front: `Key term ${n}`,
    back: `What key term ${n} means, in a sentence.`,
    hint: '',
    difficulty: 'foundation',
  };
}

function deck(count: number, from = 1) {
  return {
    json: {
      title: 'Photosynthesis',
      cards: Array.from({ length: count }, (_, i) => engineCard(from + i)),
      requested: count,
      kept: count,
      model: 'fake',
      promptVersion: 'flashcards.topic@1',
    },
  };
}

/**
 * The hub mirror these tests pick from: KS2 -> Year 5 -> Science -> Plants -> Photosynthesis,
 * taught in Years 5 and 6. The engine answers in camelCase, as the mirror's read API does.
 */
const TOPIC_ID = 4101;
const DECK_TOPIC = `hub:${TOPIC_ID}:Y5`;

function mirror() {
  engine.on('GET', `/curriculum/topics/${TOPIC_ID}`, () => ({
    json: {
      id: TOPIC_ID,
      unitId: 310,
      name: 'Photosynthesis',
      objectives: [],
      sortOrder: 1,
      unit: { id: 310, subjectId: 7, name: 'Plants', sortOrder: 1, topicCount: 4 },
      subject: { id: 7, name: 'Science', slug: 'science' },
      availableIn: [
        { keyStage: 'KS2', yearGroup: 'Y5' },
        { keyStage: 'KS2', yearGroup: 'Y6' },
      ],
      slideSummaries: [],
    },
  }));
  engine.on('GET', '/curriculum/keystages', () => ({
    json: [
      {
        code: 'KS2',
        name: 'Key Stage 2',
        sortOrder: 2,
        yearGroups: [
          { code: 'Y5', name: 'Year 5', keyStage: 'KS2', sortOrder: 5 },
          { code: 'Y6', name: 'Year 6', keyStage: 'KS2', sortOrder: 6 },
        ],
      },
    ],
  }));
}

const POSITION = () => ({
  topicId: TOPIC_ID,
  keyStage: 'KS2',
  yearGroup: 'Y5',
  count: 8,
  difficulty: 'mixed' as const,
  style: 'mixed' as const,
});

/** How many decks the engine was asked to write — the curriculum reads are not counted. */
const generateCalls = () => engine.requests.filter((req) => req.path === GENERATE).length;

beforeAll(async () => {
  // `featureVerdict` reads `process.env.FEATURES_ENABLED` lazily, so passing the flag to
  // `loadConfig` alone leaves it off and every route 404s the way a disabled feature does.
  process.env.FEATURES_ENABLED = 'flashcards';
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    FEATURES_ENABLED: 'flashcards',
  });
  app = createApp({
    config,
    modules: [flashcardsModule],
    engine: createEngineGateway(config),
    cache: createMemoryCache(),
  });
  learner = await signIn('maker@fc.test');
  other = await signIn('second@fc.test');
});

afterAll(async () => {
  await engine.stop();
  await User.deleteMany({ email: /@fc.test$/ });
});

/** Top-ups are detached in production; collected here so a case can await them. */
let background: Array<() => Promise<void>> = [];

const settle = async () => {
  while (background.length > 0) {
    for (const work of background.splice(0)) await work();
  }
};

beforeEach(async () => {
  engine.requests.length = 0;
  mirror();
  background = [];
  setBackgroundRunner((work) => {
    background.push(work);
  });
  await Promise.all([GeneratedDeck.deleteMany({}), FlashcardProgress.deleteMany({})]);
});

describe('asking for a deck', () => {
  it('sends the curriculum position to the engine and keeps what comes back', async () => {
    engine.on('POST', GENERATE, () => deck(12));

    const res = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());

    expect(res.status).toBe(201);
    expect(res.body.deck).toMatchObject({ title: 'Photosynthesis', cards: 12, generated: true });
    // Nothing studied yet, so the whole deck is waiting.
    expect(res.body.deck.due).toBe(12);

    // The names come from the hub mirror, not from the browser, which sent only the topic id
    // and the codes it was picked under.
    const sent = engine.requests.find((req) => req.path === GENERATE)!.body as {
      labels: Record<string, unknown>;
    };
    expect(sent.labels).toMatchObject({
      keyStage: 'Key Stage 2',
      yearGroup: 'Year 5',
      subject: 'Science',
      unit: 'Plants',
      topic: 'Photosynthesis',
    });
  });

  it('is the same deck for the next learner, who waits for nothing', async () => {
    engine.on('POST', GENERATE, () => deck(12));
    const first = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());
    const callsAfterFirst = generateCalls();

    const second = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', other.cookie)
      .send(POSITION());

    expect(second.status).toBe(201);
    expect(second.body.deck.id).toBe(first.body.deck.id);
    expect(second.body.generated).toBe(false);
    expect(generateCalls()).toBe(callsAfterFirst);
  });

  it('keeps one deck per year, so a topic taught in two years does not reset its cards', async () => {
    engine.on('POST', GENERATE, () => deck(12));
    const year5 = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());
    const year6 = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', other.cookie)
      .send({ ...POSITION(), yearGroup: 'Y6' });

    expect(year6.body.deck.id).not.toBe(year5.body.deck.id);
    expect(year6.body.deck.yearGroup).toBe('Year 6');
    // And the Year 5 deck still has its cards.
    const row = await GeneratedDeck.findOne({ topicId: DECK_TOPIC }).lean();
    expect(row?.cards).toHaveLength(12);
  });

  it('keeps a different deck per difficulty and per style', async () => {
    engine.on('POST', GENERATE, () => deck(12));
    const mixed = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());
    const formulae = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send({ ...POSITION(), style: 'formulae' });

    // "Photosynthesis, higher, formulae" is a different deck from "Photosynthesis, mixed".
    expect(formulae.body.deck.id).not.toBe(mixed.body.deck.id);
    expect(await GeneratedDeck.countDocuments({})).toBe(2);
  });

  it('tops a thin deck up behind the learner rather than making them wait', async () => {
    // Eight asked for, eight delivered: enough to study, short of the target the deck grows to.
    engine.sequence('POST', GENERATE, [deck(8)], () => deck(8, 100));
    await request(app).post(`${DECKS}/generate`).set('Cookie', learner.cookie).send(POSITION());
    expect(generateCalls()).toBe(1);

    // A second ask is served from what is there, and the top-up happens after the response.
    const again = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', other.cookie)
      .send(POSITION());
    expect(again.body.generated).toBe(false);
    expect(background.length).toBeGreaterThan(0);

    await settle();
    const row = await GeneratedDeck.findOne({ topicId: DECK_TOPIC }).lean();
    expect((row?.cards ?? []).length).toBeGreaterThan(8);
  });

  it('tells the engine what is already in the deck, so a top-up is new cards', async () => {
    engine.sequence('POST', GENERATE, [deck(8)], () => deck(8, 100));
    await request(app).post(`${DECKS}/generate`).set('Cookie', learner.cookie).send(POSITION());
    await request(app).post(`${DECKS}/generate`).set('Cookie', other.cookie).send(POSITION());
    await settle();

    const topUp = engine.requests.filter((req) => req.path === GENERATE).at(-1)!.body as {
      avoid: string[];
    };
    expect(topUp.avoid).toContain('Key term 1');
  });

  it('needs somebody signed in', async () => {
    const res = await request(app).post(`${DECKS}/generate`).send(POSITION());
    expect(res.status).toBe(401);
  });

  it('refuses a position that is not a position', async () => {
    const res = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send({ ...POSITION, curriculum: { keyStage: 'KS2', subjectId: 7 } });
    expect(res.status).toBe(400);
  });

  it("refuses a Content Manager id, now that the topics are the hub's", async () => {
    const res = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send({ ...POSITION(), topicId: 'aaaaaaaaaaaaaaaaaaaaaaa5' });
    expect(res.status).toBe(400);
    expect(generateCalls()).toBe(0);
  });

  it('says a topic the mirror does not hold is not in the curriculum', async () => {
    const res = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send({ ...POSITION(), topicId: 999999 });
    expect(res.status).toBe(404);
    expect(generateCalls()).toBe(0);
  });

  it('will not write cards for a year the topic is not taught in', async () => {
    const res = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send({ ...POSITION(), yearGroup: 'Y3' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('TOPIC_NOT_IN_YEAR');
    expect(generateCalls()).toBe(0);
  });
});

describe('cards that promise a picture', () => {
  function counting(withVisual: boolean) {
    return {
      json: {
        title: 'Counting to 10',
        cards: [
          {
            id: 'fc-stars',
            front: 'How many stars can you see?',
            back: '8',
            hint: '',
            difficulty: 'foundation',
            ...(withVisual
              ? {
                  visual: {
                    renderType: 'counting_objects',
                    object: 'star',
                    count: 8,
                    columns: 4,
                  },
                }
              : {}),
          },
          ...Array.from({ length: 7 }, (_, i) => engineCard(i + 1)),
        ],
        requested: 8,
        kept: 8,
        model: 'fake',
        promptVersion: 'flashcards.topic@1',
      },
    };
  }

  it('never stores one with nothing to look at', async () => {
    engine.on('POST', GENERATE, () => counting(false));
    const res = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());

    expect(res.status).toBe(201);
    const row = await GeneratedDeck.findOne({ topicId: DECK_TOPIC }).lean();
    const fronts = (row?.cards ?? []).map((card) => card.front);
    expect(fronts).not.toContain('How many stars can you see?');
  });

  it('serves it, with its picture, once the picture is there', async () => {
    engine.on('POST', GENERATE, () => counting(true));
    const made = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());

    const opened = await request(app)
      .get(`${DECKS}/${made.body.deck.id}`)
      .set('Cookie', learner.cookie);
    const stars = opened.body.cards.find(
      (card: { question: string }) => card.question === 'How many stars can you see?',
    );
    expect(stars).toBeTruthy();
    expect(stars.visual).toMatchObject({ renderType: 'counting_objects', count: 8 });
  });
});

describe('studying what was generated', () => {
  it('appears in the library once they have actually opened it', async () => {
    engine.on('POST', GENERATE, () => deck(10));
    const made = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());
    const id = made.body.deck.id;

    // A shared deck nobody here has touched is not yet *their* deck.
    const before = await request(app).get(DECKS).set('Cookie', other.cookie);
    expect(before.body.decks.map((d: { id: string }) => d.id)).not.toContain(id);

    const opened = await request(app).get(`${DECKS}/${id}`).set('Cookie', other.cookie);
    await request(app)
      .post(`${DECKS}/${id}/review`)
      .set('Cookie', other.cookie)
      .send({ results: [{ cardId: opened.body.cards[0].id, known: true }], minutes: 1 });

    const after = await request(app).get(DECKS).set('Cookie', other.cookie);
    expect(after.body.decks.map((d: { id: string }) => d.id)).toContain(id);
  });

  it('records what they knew, against the cards that are really in it', async () => {
    engine.on('POST', GENERATE, () => deck(10));
    const made = await request(app)
      .post(`${DECKS}/generate`)
      .set('Cookie', learner.cookie)
      .send(POSITION());
    const id = made.body.deck.id;
    const opened = await request(app).get(`${DECKS}/${id}`).set('Cookie', learner.cookie);

    const res = await request(app)
      .post(`${DECKS}/${id}/review`)
      .set('Cookie', learner.cookie)
      .send({
        results: [
          { cardId: opened.body.cards[0].id, known: true },
          { cardId: 'fc-not-in-this-deck', known: true },
        ],
        minutes: 3,
      });

    expect(res.status).toBe(200);
    // The invented id is ignored rather than written against.
    expect(res.body).toMatchObject({ reviewed: 1, known: 1 });
  });
});
