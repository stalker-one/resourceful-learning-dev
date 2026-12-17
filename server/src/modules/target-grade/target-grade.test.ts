import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { getFeatures } from '../../core/features/index.js';
import User from '../../legacy/models/User.js';
import type { Paper, Resolved } from './boundaries.js';
import { calculate } from './calculate.js';
import { targetGradeModule } from './index.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
let app: ReturnType<typeof createApp>;
let learner: string;

async function signIn(email: string, { role = 'student', plan = 'full-access' as string | null } = {}) {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email,
    role,
    hasActiveSubscription: plan !== null,
    subscriptionPlan: plan,
  });
  return `student_token=${jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string)}`;
}

const get = (path: string, cookie = learner) => request(app).get(`/api/target-grade${path}`).set('Cookie', cookie);
const calc = (body: object, cookie = learner) => request(app).post('/api/target-grade/calculate').set('Cookie', cookie).send(body);

const MATHS = { board: 'aqa', qualification: 'gcse', year: 2026, code: '8300' };

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'grade-calculator';
  const config = loadConfig({ ...process.env, FEATURES_ENABLED: 'grade-calculator' });
  app = createApp({ config, modules: [targetGradeModule], engine: null, cache: createMemoryCache() });
});

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await User.deleteMany({});
  learner = await signIn('learner@grade.test');
});

const paper = (code: string, max: number, boundaries: Record<string, number> = {}, scaledMax?: number): Paper => ({
  code,
  name: code,
  max,
  boundaries,
  ...(scaledMax ? { scaledMax } : {}),
});

const course = (papers: Paper[], boundaries: Record<string, number>, max = 200): Resolved => ({
  tier: { tier: null, max, boundaries, components: papers, slots: null, routes: [], estimate: false },
  option: null,
  max,
  boundaries,
  papers,
  estimate: false,
});

const ORDER = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];
const row = (result: ReturnType<typeof calculate>, grade: string) => result.grades.find((g) => g.grade === grade);

describe('calculate', () => {
  it('takes the marks already scored off the subject boundary and asks the rest of the papers left', () => {
    const result = calculate(course([paper('A', 100), paper('B', 100)], { '9': 150, '4': 80 }), ORDER, { A: 90 });
    expect(row(result, '9')).toMatchObject({ total: 150, status: 'needed', remaining: 60, papers: [{ code: 'A', need: null }, { code: 'B', need: 60 }] });
    expect(row(result, '4')).toMatchObject({ status: 'secured', remaining: 0, papers: [{ need: null }, { need: 0 }] });
    expect(result.entered).toEqual({ papers: 1, total: 90, grade: null, pace: '9' });
  });

  it('says plainly when full marks on what is left cannot reach a grade', () => {
    const result = calculate(course([paper('A', 100), paper('B', 100)], { '9': 150, '4': 80 }), ORDER, { A: 20 });
    expect(row(result, '9')).toMatchObject({ status: 'out-of-reach', remaining: 130, papers: [{ need: null }, { need: 100 }] });
    expect(row(result, '4')).toMatchObject({ status: 'needed', papers: [{ need: null }, { need: 60 }] });
  });

  it('shares what is needed like the notional boundaries do, and never above a paper’s maximum', () => {
    const even = calculate(course([paper('A', 100, { '9': 60 }), paper('B', 100, { '9': 90 })], { '9': 150 }), ORDER, {});
    expect(row(even, '9')?.papers.map((p) => p.need)).toEqual([60, 90]);
    expect(row(even, '9')?.papers.map((p) => p.notional)).toEqual([60, 90]);

    const lopsided = calculate(course([paper('A', 100, { '9': 95 }), paper('B', 100, { '9': 5 })], { '9': 150 }), ORDER, {});
    expect(row(lopsided, '9')?.papers.map((p) => p.need)).toEqual([100, 50]);
  });

  it('counts a weighted paper by its weighted marks', () => {
    // A is marked out of 50 and counts as 100: 25 raw is 50 towards the total.
    const result = calculate(course([paper('A', 50, {}, 100), paper('B', 100)], { '9': 150 }), ORDER, { A: 25 });
    expect(result.entered.total).toBe(50);
    expect(row(result, '9')?.papers[1].need).toBe(100);
  });

  it('scales papers to the total when the published papers do not add up to it', () => {
    const result = calculate(course([paper('A', 50), paper('B', 100)], { '9': 240 }, 300), ORDER, {});
    expect(row(result, '9')?.papers.map((p) => p.need)).toEqual([40, 80]);
  });

  it('gives the grade once every paper has a mark', () => {
    const papers = [paper('A', 100), paper('B', 100)];
    expect(calculate(course(papers, { '9': 150, '4': 80 }), ORDER, { A: 50, B: 40 }).entered.grade).toBe('4');
    expect(calculate(course(papers, { '9': 150, '4': 80 }), ORDER, { A: 30, B: 40 }).entered.grade).toBe('U');
  });
});

describe('/api/target-grade', () => {
  it('lists the three boards, their qualifications and June series', async () => {
    const res = await get('/options');
    expect(res.status).toBe(200);
    expect(res.body.boards.map((b: { key: string }) => b.key)).toEqual(['aqa', 'edexcel', 'ocr']);
    const aqa = res.body.boards[0];
    expect(aqa.qualifications.map((q: { key: string }) => q.key)).toEqual(['gcse', 'a-level', 'as']);
    expect(aqa.qualifications[0].years.slice(0, 3)).toEqual([2026, 2025, 2024]);
  });

  it('finds a course by its code or its name', async () => {
    const byCode = await get('/specs?board=aqa&qualification=gcse&q=8300');
    expect(byCode.body.year).toBe(2026);
    expect(byCode.body.specs[0]).toMatchObject({ code: '8300', title: 'Mathematics', tiers: ['F', 'H'] });
    const byName = await get('/specs?board=edexcel&qualification=gcse&year=2025&q=maths');
    expect(byName.body.specs.map((s: { code: string }) => s.code)).toContain('1MA1');
    expect((await get('/specs?board=ocr&qualification=a-level&q=further')).body.specs.map((s: { code: string }) => s.code)).toContain('H245');
  });

  it('opens a course with its tiers and papers', async () => {
    const res = await get('/specs/aqa/gcse/2026/8300');
    expect(res.body.spec.grades[0]).toBe('9');
    expect(res.body.spec.tiers.map((t: { tier: string }) => t.tier)).toEqual(['F', 'H']);
    expect(res.body.spec.tiers[1].components.map((p: { code: string }) => p.code)).toEqual(['8300/1H', '8300/2H', '8300/3H']);
    expect((await get('/specs/aqa/gcse/2026/9999')).body.code).toBe('COURSE_NOT_FOUND');
  });

  it('works out the marks for each grade from the board’s June boundaries', async () => {
    const higher = await calc({ ...MATHS, tier: 'H' });
    expect(higher.status).toBe(200);
    expect(higher.body.max).toBe(240);
    expect(higher.body.grades[0]).toMatchObject({ grade: '9', total: 219, status: 'needed' });
    expect(higher.body.grades[0].papers.map((p: { need: number }) => p.need)).toEqual([73, 73, 73]);
    expect(higher.body.grades.at(-1).grade).toBe('3');
    expect(higher.body.history.map((h: { year: number }) => h.year)).toEqual([2026, 2025, 2024]);

    // Foundation stops at 5.
    const foundation = await calc({ ...MATHS, tier: 'F', marks: { '8300/1F': 60 } });
    expect(foundation.body.grades.map((g: { grade: string }) => g.grade)).toEqual(['5', '4', '3', '2', '1']);
    expect(foundation.body.entered).toMatchObject({ papers: 1, total: 60 });
  });

  it('uses the boundaries of the entry option and the papers chosen', async () => {
    const history = await get('/specs/aqa/gcse/2026/8145');
    const tier = history.body.spec.tiers[0];
    expect(tier.options.length).toBeGreaterThan(50);
    const option = tier.options[3];
    const res = await calc({ ...MATHS, code: '8145', tier: null, option: option.code });
    expect(res.body.selection.option).toBe(option.code);
    expect(res.body.grades[0].total).toBe(option.boundaries['9']);
    expect(res.body.selection.papers).toHaveLength(tier.slots.length);

    // OCR sets Further Maths boundaries for each combination of optional papers.
    const fm = await get('/specs/ocr/a-level/2026/H245');
    const own = fm.body.spec.tiers[0].routes.find((r: { boundaries?: object }) => r.boundaries);
    const route = await calc({ board: 'ocr', qualification: 'a-level', year: 2026, code: 'H245', tier: null, papers: own.components });
    expect(route.body.grades[0]).toMatchObject({ grade: 'A*', total: own.boundaries['A*'] });
  });

  it('refuses marks above a paper’s maximum and papers the course does not have', async () => {
    expect((await calc({ ...MATHS, tier: 'H', marks: { '8300/1H': 81 } })).body.code).toBe('MARK_TOO_HIGH');
    expect((await calc({ ...MATHS, tier: 'H', marks: { '8300/1F': 10 } })).body.code).toBe('PAPERS_NOT_VALID');
    expect((await calc({ ...MATHS, code: '8145', tier: null, option: 'ZZ' })).body.code).toBe('OPTION_NOT_OFFERED');
    expect((await calc({ ...MATHS, code: '8145', tier: 'H' })).body.code).toBe('TIER_NOT_OFFERED');
    expect((await calc({ ...MATHS, board: 'wjec', tier: 'H' })).status).toBe(400);
  });

  it('is free for every signed-in account and closed to visitors', async () => {
    expect((await request(app).get('/api/target-grade/options')).status).toBe(401);
    expect((await get('/options', await signIn('teacher@grade.test', { role: 'teacher' }))).status).toBe(200);
    expect((await get('/options', await signIn('free@grade.test', { plan: null }))).status).toBe(200);
  });

  it('stays on when a production allowlist does not name it', () => {
    expect(getFeatures('tools-hub,test-me')['grade-calculator']).toEqual({ enabled: true });
  });
});
