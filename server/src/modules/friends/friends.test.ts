import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { parentHubModule } from '../parent-hub/index.js';
import { friendsModule } from './index.js';
import { FriendBlock, FriendRequest, Friendship } from './model.js';

let app: ReturnType<typeof createApp>;

function cookiesOf(res: request.Response): Record<string, string> {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const out: Record<string, string> = {};
  for (const line of raw ?? []) {
    const [pair] = line.split(';');
    const index = pair.indexOf('=');
    out[pair.slice(0, index)] = pair.slice(index + 1);
  }
  return out;
}

function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

const PASSWORD = 'correct horse battery';

async function signUp(email: string, displayName?: string) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: PASSWORD, name: 'Private Name', role: 'student', displayName });
  expect([200, 201]).toContain(res.status);
  return { jar: cookieHeader(cookiesOf(res)), user: res.body.user as { id: string; displayName?: string; friendCode?: string; name?: string } };
}

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'parent-hub';
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    FEATURES_ENABLED: 'parent-hub',
  });
  app = createApp({
    config,
    modules: [authModule, friendsModule, parentHubModule],
    engine: null,
    cache: createMemoryCache(),
  });
});

beforeEach(async () => {
  await User.deleteMany({});
  await FriendRequest.deleteMany({});
  await Friendship.deleteMany({});
  await FriendBlock.deleteMany({});
});

afterAll(async () => {
  await User.deleteMany({});
  await FriendRequest.deleteMany({});
  await Friendship.deleteMany({});
  await FriendBlock.deleteMany({});
});

describe('student identity', () => {
  it('mints a unique display name and friend code on register', async () => {
    const { user } = await signUp('a@friends.test', 'MathsMaster24');
    expect(user.displayName).toBe('MathsMaster24');
    expect(user.friendCode).toMatch(/^RL-[A-HJ-NP-Z2-9]{6}$/);
    expect(user.name).toBe('Private Name');
    const stored = await User.findById(user.id).lean();
    expect(stored?.displayNameKey).toBe('mathsmaster24');
  });

  it('rejects a duplicate username ignoring case', async () => {
    await signUp('a@friends.test', 'MathsMaster24');
    const again = await request(app)
      .post('/api/auth/register')
      .send({ email: 'b@friends.test', password: PASSWORD, name: 'Other', role: 'student', displayName: 'mathsmaster24' });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('DISPLAY_NAME_IN_USE');
  });
});

describe('friend requests', () => {
  it('looks up by display name or friend code without leaking private fields', async () => {
    const amy = await signUp('amy@friends.test', 'AmyLearner');
    const ben = await signUp('ben@friends.test', 'BenBuilder');

    const byName = await request(app)
      .get('/api/friends/lookup')
      .query({ q: 'BenBuilder' })
      .set('Cookie', amy.jar);
    expect(byName.status).toBe(200);
    expect(byName.body).toEqual({ displayName: 'BenBuilder', avatarUrl: null });
    expect(byName.body.name).toBeUndefined();
    expect(byName.body.email).toBeUndefined();
    expect(byName.body.id).toBeUndefined();
    expect(JSON.stringify(byName.body)).not.toContain('Private Name');

    const byCode = await request(app)
      .get('/api/friends/lookup')
      .query({ q: ben.user.friendCode })
      .set('Cookie', amy.jar);
    expect(byCode.body.displayName).toBe('BenBuilder');
  });

  it('sends, accepts and lists a friendship for both students', async () => {
    const amy = await signUp('amy@friends.test', 'AmyLearner');
    const ben = await signUp('ben@friends.test', 'BenBuilder');

    const sent = await request(app)
      .post('/api/friends/requests')
      .set('Cookie', amy.jar)
      .send({ query: 'BenBuilder' });
    expect(sent.status).toBe(201);
    expect(sent.body.status).toBe('sent');

    const graph = await request(app).get('/api/friends').set('Cookie', ben.jar);
    expect(graph.body.incoming).toHaveLength(1);
    expect(graph.body.incoming[0].displayName).toBe('AmyLearner');
    expect(graph.body.incoming[0].id).toBeTruthy();
    expect(JSON.stringify(graph.body)).not.toMatch(/amy@friends/);

    const accepted = await request(app)
      .post(`/api/friends/requests/${graph.body.incoming[0].id}/accept`)
      .set('Cookie', ben.jar);
    expect(accepted.status).toBe(200);

    const amyGraph = await request(app).get('/api/friends').set('Cookie', amy.jar);
    const benGraph = await request(app).get('/api/friends').set('Cookie', ben.jar);
    expect(amyGraph.body.friends).toHaveLength(1);
    expect(benGraph.body.friends[0].displayName).toBe('AmyLearner');
    expect(amyGraph.body.friends[0].displayName).toBe('BenBuilder');
  });

  it('refuses self, duplicates, and a second request after a block', async () => {
    const amy = await signUp('amy@friends.test', 'AmyLearner');
    await signUp('ben@friends.test', 'BenBuilder');

    const self = await request(app)
      .post('/api/friends/requests')
      .set('Cookie', amy.jar)
      .send({ query: 'AmyLearner' });
    expect(self.status).toBe(400);
    expect(self.body.code).toBe('FRIENDS_SELF');

    await request(app).post('/api/friends/requests').set('Cookie', amy.jar).send({ query: 'BenBuilder' });
    const again = await request(app).post('/api/friends/requests').set('Cookie', amy.jar).send({ query: 'BenBuilder' });
    expect(again.status).toBe(201);
    expect(again.body.status).toBe('pending');

    const benGraph = await request(app).get('/api/friends').set('Cookie', (await signUp('unused@friends.test', 'TempUser')).jar);
    void benGraph;
    const ben = await request(app).post('/api/auth/login').send({ email: 'ben@friends.test', password: PASSWORD });
    const benJar = cookieHeader(cookiesOf(ben));
    const incoming = await request(app).get('/api/friends').set('Cookie', benJar);
    await request(app)
      .post(`/api/friends/requests/${incoming.body.incoming[0].id}/accept`)
      .set('Cookie', benJar);
    const bond = await request(app).get('/api/friends').set('Cookie', benJar);
    await request(app).post(`/api/friends/${bond.body.friends[0].id}/block`).set('Cookie', benJar);

    const blocked = await request(app)
      .post('/api/friends/requests')
      .set('Cookie', amy.jar)
      .send({ query: 'BenBuilder' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('FRIENDS_REFUSED');
  });

  it('lets a parent disable friend requests for a child', async () => {
    const parent = await request(app)
      .post('/api/auth/register')
      .send({ email: 'pat@friends.test', password: PASSWORD, name: 'Pat', role: 'parent' });
    const parentJar = cookieHeader(cookiesOf(parent));
    const child = await request(app)
      .post('/api/parent/children')
      .set('Cookie', parentJar)
      .send({ name: 'Leo Khan', password: 'king', yearGroup: 'Year 7', mode: 'supervised', weeklyGoalMinutes: 180 });
    expect(child.status).toBe(201);
    const stored = await User.findById(child.body.id).lean();
    expect(stored?.friendCode).toMatch(/^RL-/);
    expect(stored?.displayName).toBeTruthy();

    const patched = await request(app)
      .patch(`/api/parent/children/${child.body.id}`)
      .set('Cookie', parentJar)
      .send({ allowFriendRequests: false });
    expect(patched.body.allowFriendRequests).toBe(false);
    const after = await User.findById(child.body.id).lean();
    expect(after?.friendRequestsEnabled).toBe(false);
  });
});
