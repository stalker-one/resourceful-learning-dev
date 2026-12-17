/**
 * The Explore shelf (#1009).
 *
 * The shelf is the engine's seeded pool, read through this service. What is worth protecting is
 * that a learner's own key stage reaches the engine, that a teacher is told they are browsing
 * the whole library rather than one year, and that an engine which is down leaves the page
 * standing — the learner's own decks are a separate request and must not fall with it.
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

const SECRET = 'test-engine-secret-0123456789';
const CATALOGUE = '/tools/flashcards/catalogue';

let app: ReturnType<typeof createApp>;
let engine: FakeEngine;
let learner: string;
let teacher: string;

const SHELF = {
  decks: [
    {
      topicId: 431,
      keyStage: 'KS2',
      yearGroup: 'Year 4',
      subject: 'Maths',
      unit: 'Unit 8: Fractions',
      topic: '4. Ordering fractions',
      cards: 12,
      coverKey: null,
    },
  ],
};

async function signIn(email: string, role: 'student' | 'teacher'): Promise<string> {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email,
    role,
    hasActiveSubscription: true,
    subscriptionPlan: 'full-access',
  });
  const token = jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string);
  return `student_token=${token}`;
}

beforeAll(async () => {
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
  learner = await signIn('shelf-learner@fc.test', 'student');
  teacher = await signIn('shelf-teacher@fc.test', 'teacher');
});

afterAll(async () => {
  await engine.stop();
  await User.deleteMany({ email: /@fc.test$/ });
});

beforeEach(() => {
  engine.requests.length = 0;
  engine.on('GET', CATALOGUE, () => ({ json: SHELF }));
});

const asked = () => engine.requests.filter((req) => req.path === CATALOGUE).at(-1);

describe('browsing the seeded library', () => {
  it('passes a learner key stage through to the engine', async () => {
    const res = await request(app).get('/api/flashcards/explore?keyStage=KS2').set('Cookie', learner);

    expect(res.status).toBe(200);
    expect(res.body.decks).toHaveLength(1);
    expect(res.body.decks[0]).toMatchObject({ topicId: 431, topic: '4. Ordering fractions' });
    expect(asked()?.query.get('keyStage')).toBe('KS2');
  });

  it('tells a teacher they are browsing the whole library', async () => {
    const res = await request(app).get('/api/flashcards/explore').set('Cookie', teacher);

    expect(res.status).toBe(200);
    // The page's wording hangs off this, so it has to be right.
    expect(res.body.scope).toBe('all');
  });

  it('calls a learner a learner', async () => {
    const res = await request(app).get('/api/flashcards/explore').set('Cookie', learner);

    expect(res.body.scope).toBe('learner');
  });

  it('is an empty shelf rather than an error when the engine will not answer', async () => {
    engine.on('GET', CATALOGUE, () => ({
      engineError: { code: 'UNAVAILABLE', message: 'engine down', status: 503 },
    }));

    const res = await request(app).get('/api/flashcards/explore').set('Cookie', learner);

    expect(res.status).toBe(200);
    expect(res.body.decks).toEqual([]);
  });

  it('refuses a limit beyond what a page can hold', async () => {
    const res = await request(app).get('/api/flashcards/explore?limit=500').set('Cookie', learner);

    expect(res.status).toBe(400);
    // And nothing was asked of the engine on the way to refusing.
    expect(asked()).toBeUndefined();
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app).get('/api/flashcards/explore');

    expect(res.status).toBe(401);
  });
});
