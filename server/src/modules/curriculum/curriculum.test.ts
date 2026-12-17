import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryCache } from '../../core/cache/index.js';
import { createApp } from '../../app.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import { FakeEngine } from '../../test/fakeEngine.js';
import { curriculumModule } from './index.js';

const SECRET = 'test-engine-secret-0123456789';

let engine: FakeEngine;

function build(env: Record<string, string> = {}) {
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    ENGINE_TIMEOUT_READ_MS: '500',
    CURRICULUM_CACHE_TTL_S: '300',
    ...env,
  });
  const cache = createMemoryCache();
  const app = createApp({ config, modules: [curriculumModule], engine: createEngineGateway(config), cache });
  return { app, cache };
}

beforeAll(async () => {
  engine = new FakeEngine();
  await engine.start();
});
afterAll(async () => {
  await engine.stop();
});
beforeEach(() => {
  engine.requests.length = 0;
  engine
    .on('GET', '/curriculum/keystages', () => ({
      json: [
        { code: 'KS3', name: 'KS3', sortOrder: 0, yearGroups: [{ code: 'Year 7', name: 'Year 7', keyStage: 'KS3', sortOrder: 0 }] },
        { code: 'KS4', name: 'KS4', sortOrder: 1, yearGroups: [{ code: 'GCSE', name: 'GCSE', keyStage: 'KS4', sortOrder: 0 }] },
      ],
    }))
    .on('GET', '/curriculum/years', (req) => ({
      json: req.query.get('keyStage') === 'KS4' ? [{ code: 'GCSE', name: 'GCSE', keyStage: 'KS4', sortOrder: 0 }] : [],
    }))
    .on('GET', '/curriculum/subjects', () => ({ json: [{ id: 13, name: 'Biology', slug: null }] }))
    .on('GET', '/curriculum/units', () => ({
      json: [{ id: 173, subjectId: 13, name: 'UNIT 1: Cells', sortOrder: 0, topicCount: 7 }],
    }))
    .on('GET', '/curriculum/topics', () => ({
      json: [{ id: 827, unitId: 173, name: '1. Cells', objectives: ['Label a cell'], sortOrder: 0 }],
    }))
    .on('GET', '/curriculum/topics/827', () => ({ json: { id: 827, name: '1. Cells', unit: { id: 173 } } }))
    .on('GET', '/curriculum/search', (req) => ({ json: { query: req.query.get('q'), hits: [], total: 0 } }));
});

describe('GET /api/curriculum/*', () => {
  it('re-keys key stages and years to picker options on both spellings', async () => {
    const { app } = build();
    const dashed = await request(app).get('/api/curriculum/key-stages');
    expect(dashed.status).toBe(200);
    expect(dashed.body).toEqual([{ id: 'KS3', name: 'KS3' }, { id: 'KS4', name: 'KS4' }]);
    expect(dashed.headers['x-cache']).toBe('MISS');

    const plain = await request(app).get('/api/curriculum/keystages');
    expect(plain.body).toEqual(dashed.body);

    const years = await request(app).get('/api/curriculum/years').query({ keyStage: 'KS4' });
    expect(years.body).toEqual([{ id: 'GCSE', name: 'GCSE' }]);
    expect(engine.requests.at(-1)?.query.get('keyStage')).toBe('KS4');
  });

  it('maps subjects, units and topics (objectives → skills) and forwards the filters', async () => {
    const { app } = build();
    const subjects = await request(app).get('/api/curriculum/subjects').query({ keyStage: 'KS3', yearGroup: 'Year 7' });
    expect(subjects.body).toEqual([{ id: 13, name: 'Biology' }]);
    expect(Object.fromEntries(engine.requests.at(-1)!.query)).toEqual({ keyStage: 'KS3', yearGroup: 'Year 7' });

    const units = await request(app).get('/api/curriculum/units').query({ subjectId: 13, keyStage: 'KS3', yearGroup: 'Year 7' });
    expect(units.body).toEqual([{ id: 173, name: 'UNIT 1: Cells', subjectId: 13, topicCount: 7 }]);

    const topics = await request(app).get('/api/curriculum/topics').query({ unitId: 173 });
    expect(topics.body).toEqual([{ id: 827, name: '1. Cells', unitId: 173, skills: ['Label a cell'] }]);

    const detail = await request(app).get('/api/curriculum/topics/827');
    expect(detail.body).toEqual({ id: 827, name: '1. Cells', unit: { id: 173 } });

    const search = await request(app).get('/api/curriculum/search').query({ q: 'cells', keyStage: 'KS3' });
    expect(search.body).toEqual({ query: 'cells', hits: [], total: 0 });
  });

  it('validates required parameters before calling the engine', async () => {
    const { app } = build();
    for (const [path, code] of [
      ['/api/curriculum/years', 'VALIDATION_ERROR'],
      ['/api/curriculum/units', 'VALIDATION_ERROR'],
      ['/api/curriculum/topics', 'VALIDATION_ERROR'],
      ['/api/curriculum/search', 'VALIDATION_ERROR'],
      ['/api/curriculum/topics/abc', 'VALIDATION_ERROR'],
    ]) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(400);
      expect(res.body.code, path).toBe(code);
    }
    expect(engine.requests).toHaveLength(0);
  });

  it('serves repeated requests from the cache, keyed by path and query', async () => {
    const { app, cache } = build();
    await request(app).get('/api/curriculum/subjects').query({ keyStage: 'KS3', yearGroup: 'Year 7' });
    const hit = await request(app).get('/api/curriculum/subjects').query({ yearGroup: 'Year 7', keyStage: 'KS3' });
    expect(hit.headers['x-cache']).toBe('HIT');
    expect(hit.body).toEqual([{ id: 13, name: 'Biology' }]);
    await request(app).get('/api/curriculum/subjects').query({ keyStage: 'KS4', yearGroup: 'GCSE' });
    expect(engine.requests.filter((r) => r.path === '/curriculum/subjects')).toHaveLength(2);

    await cache.clear('curriculum:');
    const miss = await request(app).get('/api/curriculum/subjects').query({ keyStage: 'KS3', yearGroup: 'Year 7' });
    expect(miss.headers['x-cache']).toBe('MISS');
  });

  it('passes engine errors through and reports an unreachable engine as 503', async () => {
    engine.on('GET', '/curriculum/keystages', () => ({
      engineError: { code: 'SYNC_PENDING', message: 'The curriculum mirror is empty', status: 503 },
    }));
    const { app } = build();
    const pending = await request(app).get('/api/curriculum/key-stages');
    expect(pending.status).toBe(503);
    expect(pending.body).toMatchObject({ code: 'SYNC_PENDING', message: 'The curriculum mirror is empty' });

    const down = createApp({
      config: loadConfig({ ...process.env, ENGINE_BASE_URL: 'http://127.0.0.1:1', ENGINE_SERVICE_SECRET: SECRET }),
      modules: [curriculumModule],
      cache: createMemoryCache(),
    });
    const res = await request(down).get('/api/curriculum/key-stages');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('ENGINE_UNAVAILABLE');
  });

  it('answers ENGINE_NOT_CONFIGURED when no engine is configured', async () => {
    const app = createApp({
      config: loadConfig({ ...process.env, ENGINE_BASE_URL: '', ENGINE_SERVICE_SECRET: '' }),
      modules: [curriculumModule],
      cache: createMemoryCache(),
    });
    const res = await request(app).get('/api/curriculum/key-stages');
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('ENGINE_NOT_CONFIGURED');
  });
});
