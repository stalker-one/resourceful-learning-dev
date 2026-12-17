import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import Grade from '../../legacy/models/Grade.js';
import KeyStage from '../../legacy/models/KeyStage.js';
import PastPaper from '../../legacy/models/PastPaper.js';
import Quiz from '../../legacy/models/Quiz.js';
import SchoolSubject from '../../legacy/models/SchoolSubject.js';
import Topic from '../../legacy/models/Topic.js';
import Unit from '../../legacy/models/Unit.js';
import User from '../../legacy/models/User.js';
import { FakeEngine } from '../../test/fakeEngine.js';
import { resetSiteIndex, youtubePoster } from './catalogue.js';
import { styleOf } from './chat.js';
import { learningAssistantModule } from './index.js';
import { AssistantTopicRequest } from './model.js';
import { MODEL_REPLIES_PER_DAY, mayUseModel, type Visitor } from './visitor.js';

const SECRET = 'assistant-secret';
const JWT = process.env.JWT_SECRET || 'test-secret';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const adminCookie = () => `admin_token=${jwt.sign({ id: 'admin-1', email: 'a@x.test' }, JWT)}`;

let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let offline: ReturnType<typeof createApp>;
let photosynthesisId: string;
const cache = createMemoryCache();
const studentCookie = (id: string) => `student_token=${jwt.sign({ id, email: 'teacher@x.test' }, JWT)}`;

const TOOLS = [{ key: 'flashcards', title: 'Smart Flashcards', blurb: 'Revise with cards', path: '/flashcards', tags: ['All Subjects'] }];

beforeAll(async () => {
  process.env.FEATURES_ENABLED = 'learning-assistant';
  engine = new FakeEngine();
  await engine.start();
  const env = { ...process.env, ENGINE_SERVICE_SECRET: SECRET, FEATURES_ENABLED: 'learning-assistant' };
  const config = loadConfig({ ...env, ENGINE_BASE_URL: engine.baseUrl });
  app = createApp({ config, modules: [learningAssistantModule], engine: createEngineGateway(config), cache });
  const bare = loadConfig({ ...env, ENGINE_BASE_URL: '' });
  offline = createApp({ config: bare, modules: [learningAssistantModule], engine: null, cache: createMemoryCache() });
});

afterAll(async () => {
  await engine.stop();
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  engine.requests.length = 0;
  resetSiteIndex();
  await cache.clear();
  await Promise.all([KeyStage, Grade, SchoolSubject, Unit, Topic, Quiz, PastPaper, AssistantTopicRequest, User].map((m) => m.deleteMany({})));
  const ks3 = await KeyStage.create({ key: 'ks3', name: 'Key Stage 3' });
  const y7 = await Grade.create({ key: 'y7', name: 'Year 7', keyStageId: ks3._id });
  const bio = await SchoolSubject.create({ key: 'biology', name: 'Biology', gradeId: y7._id });
  const plants = await Unit.create({ key: 'plants', name: 'Plants', gradeId: y7._id, subjectId: bio._id });
  const topic = await Topic.create({
    key: 'photosynthesis',
    name: 'Photosynthesis',
    gradeId: y7._id,
    subjectId: bio._id,
    unitId: plants._id,
    videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    resources: { videos: [], worksheets: [{ title: 'Sheet', url: 'https://x.test/sheet.pdf' }] },
  });
  photosynthesisId = String(topic._id);
  await Quiz.create({ title: 'Photosynthesis quiz', subject: 'science', unit: 'plants', topicId: topic._id, questions: [] });
  await PastPaper.create({ subject: 'maths', examYear: 2023, board: 'AQA', isPublic: true });
});

const chat = (body: Record<string, unknown>, on = app) => request(on).post('/api/assistant/chat').send({ tools: TOOLS, ...body });

describe("Riley's voice and posters", () => {
  it('talks to KS1/KS2 and KS3/KS4 differently', () => {
    expect(styleOf('Reception')).toBe('young');
    expect(styleOf('Year 4')).toBe('young');
    expect(styleOf('Year 6')).toBe('young');
    expect(styleOf('Year 7')).toBe('older');
    expect(styleOf('Year 11')).toBe('older');
    expect(styleOf('GCSE')).toBe('older');
    expect(styleOf(null)).toBeNull();
  });

  it('finds the poster of a YouTube video', () => {
    const poster = 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg';
    expect(youtubePoster('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toBe(poster);
    expect(youtubePoster('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe(poster);
    expect(youtubePoster('https://vimeo.com/123')).toBe('');
  });
});

describe('POST /api/assistant/chat (#1254)', () => {
  it('shows only real cards, with what the topic has and a kind word about the year', async () => {
    engine.on('POST', '/tools/learning-assistant/reply', () => ({
      json: {
        reply: "Great! I've found the best match for you.",
        picks: [`topic:${photosynthesisId}`, 'topic:made-up'],
        searchTerms: [],
        followUp: null,
        offerRequest: false,
        suggestions: ['Past papers', 'French vocabulary', 'Photosynthesis'],
        tip: 'Great revision for Year 8!',
      },
    }));
    const res = await chat({ message: "I'm in Year 8 and learning about fotosynthesis" });
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('model');
    expect(res.body.reply).toBe("Great! I've found the best match for you.");
    expect(res.body.cards).toHaveLength(1);
    expect(res.body.cards[0]).toMatchObject({
      title: 'Photosynthesis',
      subtitle: 'Biology · Year 7 (KS3)',
      href: `/skill-quest/topic/${photosynthesisId}`,
      note: "This topic is in Year 7, but it's perfect for what you're learning in Year 8.",
      imageUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    });
    expect(res.body).toMatchObject({ tip: 'Great revision for Year 8!', steps: [], showMenu: false });
    expect(res.body.cards[0].links.map((l: { label: string }) => l.label)).toEqual(['Video', 'Practice', 'Quiz']);
    // A chip for something the site does not have would only lead to "I couldn't find that",
    // and one for the card already shown would only show it again (#1256).
    expect(res.body.suggestions).toEqual(['Past papers']);

    const sent = engine.requests[0]!.body as { candidates: { id: string }[]; yearGroup: string; round: number; style: string };
    expect(sent.style).toBe('older');
    expect(sent.candidates.map((c) => c.id)).toContain(`topic:${photosynthesisId}`);
    expect(sent.yearGroup).toBe('Year 8');
    expect(sent.round).toBe(1);
  });

  it('searches again with the words the model suggests', async () => {
    let call = 0;
    engine.on('POST', '/tools/learning-assistant/reply', (req) => {
      call += 1;
      const ids = (req.body as { candidates: { id: string }[] }).candidates.map((c) => c.id);
      return call === 1
        ? { json: { reply: 'Let me look.', picks: [], searchTerms: ['photosynthesis'], followUp: null, offerRequest: false, suggestions: [] } }
        : { json: { reply: 'Found it!', picks: ids.slice(0, 1), searchTerms: [], followUp: null, offerRequest: false, suggestions: [] } };
    });
    const res = await chat({ message: 'how do green leaves make their food' });
    expect(call).toBe(2);
    expect((engine.requests[1]!.body as { round: number }).round).toBe(2);
    expect(res.body.cards[0].title).toBe('Photosynthesis');
  });

  it('offers a request alongside close alternatives when the exact topic is not on RL (#1256)', async () => {
    engine.on('POST', '/tools/learning-assistant/reply', (req) => {
      const ids = (req.body as { candidates: { id: string }[] }).candidates.map((c) => c.id);
      return {
        json: {
          reply: "Chlorophyll isn't on RL yet, but this is close.",
          picks: ids.slice(0, 1),
          searchTerms: [],
          followUp: null,
          offerRequest: true,
          suggestions: [],
        },
      };
    });
    const res = await chat({ message: 'photosynthesis chlorophyll pigments' });
    expect(res.body.cards).toHaveLength(1);
    expect(res.body.offerRequest).toBe(true);
  });

  it('still finds things when the engine fails, and offers a request when nothing is there', async () => {
    engine.on('POST', '/tools/learning-assistant/reply', () => ({ status: 500, text: 'down' }));
    const found = await chat({ message: 'photosynthesis' });
    expect(found.body.source).toBe('search');
    expect(found.body.cards[0].title).toBe('Photosynthesis');

    const tool = await chat({ message: 'flashcards', category: 'tools' }, offline);
    expect(tool.body.cards[0]).toMatchObject({ title: 'Smart Flashcards', href: '/flashcards' });

    // A game is found as a game: "spelling bee game" is BuzzOff.
    const buzz = { key: 'buzz-off', title: 'BuzzOff', blurb: 'A multiplayer spelling bee against your friends, live.', path: '/buzz-off', tags: ['English', 'Game'] };
    const game = await chat({ message: 'spelling bee game', tools: [...TOOLS, buzz] }, offline);
    expect(game.body.cards[0]).toMatchObject({ title: 'BuzzOff', href: '/buzz-off' });

    const papers = await chat({ message: 'maths past papers' }, offline);
    expect(papers.body.cards[0].title).toBe('AQA Maths past papers');

    const none = await chat({ message: 'quantum chromodynamics' }, offline);
    expect(none.body).toMatchObject({ cards: [], offerRequest: true });

    const hello = await chat({ message: 'hi' }, offline);
    expect(hello.body).toMatchObject({ cards: [], offerRequest: false, showMenu: true });
  });

  it('reuses the answer to a first message, but never one that follows a conversation', async () => {
    let calls = 0;
    engine.on('POST', '/tools/learning-assistant/reply', (req) => {
      calls += 1;
      const ids = (req.body as { candidates: { id: string }[] }).candidates.map((c) => c.id);
      return { json: { reply: 'Here you go.', picks: ids.slice(0, 1), searchTerms: [], followUp: null, offerRequest: false, suggestions: [] } };
    });
    const first = await chat({ message: 'Photosynthesis' });
    const again = await chat({ message: 'photosynthesis!' });
    expect(calls).toBe(1);
    expect(again.body).toEqual(first.body);

    await chat({ message: 'photosynthesis', history: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'Hello!' }] });
    expect(calls).toBe(2);
    await chat({ message: 'photosynthesis', category: 'topics' });
    expect(calls).toBe(3);
  });

  it('knows a learner signed in on the learner pages, and keeps their id on a request', async () => {
    engine.on('POST', '/tools/learning-assistant/reply', () => ({
      json: { reply: 'Hello!', picks: [], searchTerms: [], followUp: null, offerRequest: false, suggestions: [] },
    }));
    const teacher = await User.create({ email: 'teacher@x.test', password_hash: 'x', name: 'T', role: 'teacher' });
    const id = String(teacher._id);
    await chat({ message: 'fractions' }).set('Cookie', studentCookie(id));
    const who = JSON.parse(Buffer.from(String(engine.requests[0]!.headers['x-user-context']), 'base64').toString('utf8'));
    expect(who).toMatchObject({ user_id: id, role: 'teacher' });
    expect((engine.requests[0]!.body as { role: string }).role).toBe('teacher');

    const sent = await request(app)
      .post('/api/assistant/requests')
      .set('Cookie', studentCookie(id))
      .send({ text: 'Fractions for Year 5' });
    expect(sent.status).toBe(201);
    const stored = await AssistantTopicRequest.findOne({}).lean();
    expect(String(stored?.userId)).toBe(id);
    expect(stored?.role).toBe('teacher');

    await chat({ message: 'decimals' }).set('Cookie', 'student_token=not-a-token');
    expect((engine.requests[1]!.body as { role: string }).role).toBe('student');
  });

  it('never links a tool to another site, and opens a tool with nested pages at its own address', async () => {
    const tools = [
      { key: 'evil', title: 'Evil Flashcards', blurb: '', path: 'https://evil.test', tags: [] },
      { key: 'sneaky', title: 'Sneaky Flashcards', blurb: '', path: '//evil.test/x', tags: [] },
      { key: 'lesson-studio', title: 'LessonStudio', blurb: 'Plan lessons', path: '/lesson-studio/*', tags: [] },
      ...TOOLS,
    ];
    const res = await chat({ message: 'flashcards', category: 'tools', tools }, offline);
    expect(res.status).toBe(200);
    expect(res.body.cards.map((c: { href: string }) => c.href)).toEqual(['/flashcards']);
    const studio = await chat({ message: 'lessonstudio', category: 'tools', tools }, offline);
    expect(studio.body.cards[0]).toMatchObject({ title: 'LessonStudio', href: '/lesson-studio' });
  });

  it('finds Macbeth on the English Hub and will not say the site teaches computing', async () => {
    const found = await chat({ message: 'macbeth' }, offline);
    expect(found.body.cards[0]).toMatchObject({ title: 'Macbeth', href: '/english-hub/macbeth', kind: 'english' });
    expect(found.body.reply.toLowerCase()).not.toMatch(/computing/);

    engine.on('POST', '/tools/learning-assistant/reply', () => ({
      json: {
        reply: 'We do not have English literature topics just yet, since we are currently focusing on maths, science and computing.',
        picks: [],
        searchTerms: [],
        followUp: null,
        offerRequest: true,
        suggestions: ['Study packs', 'Past papers'],
      },
    }));
    const grounded = await chat({ message: 'macbeth' });
    expect(grounded.body.cards[0]).toMatchObject({ title: 'Macbeth', href: '/english-hub/macbeth' });
    expect(grounded.body.reply.toLowerCase()).not.toMatch(/computing|do not have/);
    expect(grounded.body.offerRequest).toBe(false);

    engine.on('POST', '/tools/learning-assistant/reply', () => ({ status: 500, text: 'down' }));
    const teacher = await User.create({ email: 'teacher-riley@x.test', password_hash: 'x', name: 'T', role: 'teacher' });
    const forClass = await chat({ message: 'macbeth' }).set('Cookie', studentCookie(String(teacher._id)));
    expect(forClass.body.source).toBe('search');
    expect(forClass.body.cards[0].title).toBe('Macbeth');
    expect(forClass.body.reply).toMatch(/class/);
  });
});

describe('Request this topic (#1254)', () => {
  it('stores a request, and only admins can read them', async () => {
    const res = await request(app)
      .post('/api/assistant/requests')
      .send({ text: 'Quantum physics for Year 9', query: 'quantum', yearGroup: 'Year 9', page: '/skill-quest' });
    expect(res.status).toBe(201);

    expect((await request(app).get('/api/admin/assistant/requests')).status).toBe(401);
    const list = await request(app).get('/api/admin/assistant/requests').set('Cookie', adminCookie());
    expect(list.status).toBe(200);
    expect(list.body.requests[0]).toMatchObject({ text: 'Quantum physics for Year 9', yearGroup: 'Year 9', status: 'new' });

    const done = await request(app)
      .patch(`/api/admin/assistant/requests/${list.body.requests[0].id}`)
      .set('Cookie', adminCookie())
      .send({ status: 'done' });
    expect(done.body.status).toBe('done');
  });
});

describe('daily model allowance (#1254)', () => {
  const guest: Visitor = { user: { userId: 'guest', role: 'student', schoolId: 'default' }, signedIn: false, accountId: null, allowanceKey: 'ip:1.2.3.4' };
  const member: Visitor = { ...guest, signedIn: true, allowanceKey: 'user:abc' };

  it('lets a guest and an account ask the model up to their daily limit, then answers from search', async () => {
    const store = createMemoryCache();
    const day = new Date('2026-12-10T09:00:00Z');
    for (let i = 0; i < MODEL_REPLIES_PER_DAY.guest; i += 1) expect(await mayUseModel(store, guest, day)).toBe(true);
    expect(await mayUseModel(store, guest, day)).toBe(false);
    expect(await mayUseModel(store, member, day)).toBe(true);
    expect(await mayUseModel(store, guest, new Date('2026-12-11T09:00:00Z'))).toBe(true);
  });

  it('answers from search without asking the engine once the allowance is used', async () => {
    engine.on('POST', '/tools/learning-assistant/reply', () => ({
      json: { reply: 'Model', picks: [], searchTerms: [], followUp: null, offerRequest: false, suggestions: [] },
    }));
    const today = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < MODEL_REPLIES_PER_DAY.guest; i += 1) await cache.incr(`assistant:model:${today}:ip:::ffff:127.0.0.1`, 60);
    for (let i = 0; i < MODEL_REPLIES_PER_DAY.guest; i += 1) await cache.incr(`assistant:model:${today}:ip:127.0.0.1`, 60);
    for (let i = 0; i < MODEL_REPLIES_PER_DAY.guest; i += 1) await cache.incr(`assistant:model:${today}:ip:::1`, 60);
    const res = await chat({ message: 'photosynthesis' });
    expect(res.body.source).toBe('search');
    expect(res.body.cards[0].title).toBe('Photosynthesis');
    expect(engine.requests).toHaveLength(0);
  });
});
