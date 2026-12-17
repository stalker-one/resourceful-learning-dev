import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import {
  resolveTemplate,
  templateForEngine,
  WorksheetTemplate,
} from '../../core/worksheetTemplates/index.js';
import User from '../../legacy/models/User.js';
import { FakeEngine } from '../../test/fakeEngine.js';
import { worksheetTemplatesModule } from './index.js';

/**
 * The worksheet template builder (#200): who may see and change a template, which one applies to
 * a curriculum position, and what the editor's preview asks the engine for.
 */

const SECRET = 'test-engine-secret-0123456789';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;

let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let platformAdmin: { id: string; cookie: string };
let schoolAdmin: { id: string; cookie: string };
let learner: { id: string; cookie: string };

async function signIn(email: string, role: string): Promise<{ id: string; cookie: string }> {
  const user = await User.create({ email, password_hash: 'x', name: email, role });
  const token = jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string);
  return { id: user._id.toString(), cookie: `student_token=${token}` };
}

const TEMPLATE = {
  name: 'Oakwood house style',
  keyStage: 'KS3',
  overrides: { type: { bodyPt: 13 }, show: { marks: false }, brand: { primary: '#7a1fa2' } },
};

beforeAll(async () => {
  process.env.FEATURES_ENABLED = 'worksheet-builder';
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    FEATURES_ENABLED: 'worksheet-builder',
  });
  app = createApp({
    config,
    modules: [worksheetTemplatesModule],
    engine: createEngineGateway(config),
  });
  platformAdmin = await signIn('templates-platform@example.test', 'admin');
  schoolAdmin = await signIn('templates-school@example.test', 'teacher');
  learner = await signIn('templates-learner@example.test', 'student');
});

afterAll(async () => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
  await engine.stop();
});

beforeEach(async () => {
  engine.requests.length = 0;
  await WorksheetTemplate.deleteMany({});
});

describe('who may build a template', () => {
  it('lets staff create one, and keeps a learner out', async () => {
    const created = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Oakwood house style', version: 1 });
    expect(created.body.overrides.type.bodyPt).toBe(13);

    const denied = await request(app)
      .get('/api/worksheet-templates')
      .set('Cookie', learner.cookie);
    expect(denied.status).toBe(403);
  });

  it('shows a school its own templates and the platform default, not another school', async () => {
    await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);
    await WorksheetTemplate.create({ ...TEMPLATE, name: 'Platform default', schoolId: null });
    // Schools arrive properly in #30; until then every signed-in user is in the default school,
    // so another school's row is exercised here and through the resolver below.
    await WorksheetTemplate.create({ ...TEMPLATE, name: 'Elmfield', schoolId: 'elmfield' });

    const res = await request(app).get('/api/worksheet-templates').set('Cookie', schoolAdmin.cookie);
    expect(res.status).toBe(200);
    const names = (res.body.items as Array<{ name: string }>).map((item) => item.name).sort();
    expect(names).toContain('Platform default');
    expect(names).toContain('Oakwood house style');
    expect(names).not.toContain('Elmfield');
  });

  it('refuses a school admin the platform default, and allows a platform admin', async () => {
    const platform = await WorksheetTemplate.create({ ...TEMPLATE, schoolId: null });

    const refused = await request(app)
      .patch(`/api/worksheet-templates/${platform.id}`)
      .set('Cookie', schoolAdmin.cookie)
      .send({ name: 'Mine now' });
    expect(refused.status).toBe(403);

    const allowed = await request(app)
      .patch(`/api/worksheet-templates/${platform.id}`)
      .set('Cookie', platformAdmin.cookie)
      .send({ name: 'House default' });
    expect(allowed.status).toBe(200);
    expect(allowed.body).toMatchObject({ name: 'House default', version: 2 });
  });
});

describe('editing', () => {
  it('bumps the version on every save, so a cached PDF is never reused', async () => {
    const created = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);

    const saved = await request(app)
      .patch(`/api/worksheet-templates/${created.body.id}`)
      .set('Cookie', schoolAdmin.cookie)
      .send({ overrides: { type: { bodyPt: 15 } } });
    expect(saved.status).toBe(200);
    expect(saved.body.version).toBe(2);
    expect(saved.body.overrides.type.bodyPt).toBe(15);
  });

  it('saves an arrangement of blocks, each with its own settings', async () => {
    // `overrides` is strict, so a group it does not name is a 400 rather than a silent drop —
    // which is how an arrangement that looked saved in the designer never reached the sheet.
    const created = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);

    const saved = await request(app)
      .patch(`/api/worksheet-templates/${created.body.id}`)
      .set('Cookie', schoolAdmin.cookie)
      .send({
        overrides: {
          blocks: [
            { kind: 'worked-example', span: 'full', title: 'Have a go' },
            {
              kind: 'short-questions',
              columns: 3,
              colour: 'success',
              images: false,
              source: 'static',
              content: 'Read each question twice.',
            },
            { kind: 'challenge', show: false },
          ],
        },
      });

    expect(saved.status).toBe(200);
    expect(saved.body.overrides.blocks).toHaveLength(3);
    expect(saved.body.overrides.blocks[1]).toMatchObject({
      kind: 'short-questions',
      columns: 3,
      colour: 'success',
      images: false,
      source: 'static',
    });
    expect(saved.body.overrides.blocks[2]).toMatchObject({ kind: 'challenge', show: false });
  });

  it('saves the pictures a teacher uploaded, with what each one is for', async () => {
    const created = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);

    const saved = await request(app)
      .patch(`/api/worksheet-templates/${created.body.id}`)
      .set('Cookie', schoolAdmin.cookie)
      .send({
        overrides: {
          images: [
            { url: '/api/uploads/worksheet-templates/panda.png', role: 'mascot', alt: 'Panda' },
            { url: '/api/uploads/worksheet-templates/cup.png', blockKind: 'challenge', align: 'left' },
          ],
        },
      });

    expect(saved.status).toBe(200);
    expect(saved.body.overrides.images).toHaveLength(2);
    expect(saved.body.overrides.images[0]).toMatchObject({ role: 'mascot', alt: 'Panda' });
    expect(saved.body.overrides.images[1]).toMatchObject({ blockKind: 'challenge', align: 'left' });
  });

  it('refuses a picture role or alignment that is not one of ours', async () => {
    const created = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);

    for (const images of [
      [{ url: '/x.png', role: 'wallpaper' }],
      [{ url: '/x.png', align: 'diagonal' }],
      [{ url: '/x.png', width: 500 }],
    ]) {
      const refused = await request(app)
        .patch(`/api/worksheet-templates/${created.body.id}`)
        .set('Cookie', schoolAdmin.cookie)
        .send({ overrides: { images } });
      expect(refused.status).toBe(400);
    }
  });

  it('will not take a block setting that is not one of ours', async () => {
    const created = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);

    for (const blocks of [
      [{ kind: 'short-questions', colour: 'hot-pink' }],
      [{ kind: 'short-questions', columns: 9 }],
      [{ kind: 'short-questions', difficulty: 'hard' }],
    ]) {
      const refused = await request(app)
        .patch(`/api/worksheet-templates/${created.body.id}`)
        .set('Cookie', schoolAdmin.cookie)
        .send({ overrides: { blocks } });
      expect(refused.status).toBe(400);
    }
  });

  it('duplicates a template and resets one back to the key stage', async () => {
    const platform = await WorksheetTemplate.create({ ...TEMPLATE, name: 'Platform', schoolId: null });

    const copy = await request(app)
      .post(`/api/worksheet-templates/${platform.id}/duplicate`)
      .set('Cookie', schoolAdmin.cookie)
      .send({});
    expect(copy.status).toBe(201);
    expect(copy.body).toMatchObject({ name: 'Platform (copy)', isDefault: false });
    expect(copy.body.overrides.type.bodyPt).toBe(13);

    const reset = await request(app)
      .post(`/api/worksheet-templates/${copy.body.id}/reset`)
      .set('Cookie', schoolAdmin.cookie)
      .send({});
    expect(reset.status).toBe(200);
    expect(reset.body.overrides).toEqual({});
    expect(reset.body.version).toBe(2);
  });

  it('rejects a colour that is not a colour and a size that is absurd', async () => {
    const colour = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send({ ...TEMPLATE, overrides: { brand: { primary: 'purple' } } });
    expect(colour.status).toBe(400);

    const size = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send({ ...TEMPLATE, overrides: { type: { bodyPt: 400 } } });
    expect(size.status).toBe(400);
  });

  it('exports and imports as JSON', async () => {
    const created = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);
    const exported = await request(app)
      .get(`/api/worksheet-templates/${created.body.id}`)
      .set('Cookie', schoolAdmin.cookie);
    expect(exported.status).toBe(200);

    const imported = await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send({
        name: `${exported.body.name} (imported)`,
        keyStage: exported.body.keyStage,
        yearGroup: exported.body.yearGroup,
        subjectId: exported.body.subjectId,
        overrides: exported.body.overrides,
      });
    expect(imported.status).toBe(201);
    expect(imported.body.overrides).toEqual(exported.body.overrides);
  });
});

describe('which template applies', () => {
  it('takes the most specific match, and a school beats the platform', async () => {
    await WorksheetTemplate.create({ ...TEMPLATE, name: 'Platform KS3', schoolId: null });
    await WorksheetTemplate.create({ ...TEMPLATE, name: 'Oakwood KS3', schoolId: 'oakwood' });
    await WorksheetTemplate.create({
      ...TEMPLATE,
      name: 'Oakwood Y8 Maths',
      schoolId: 'oakwood',
      yearGroup: 'Year 8',
      subjectId: 9,
    });

    const exact = await resolveTemplate({
      schoolId: 'oakwood',
      keyStage: 'KS3',
      yearGroup: 'Year 8',
      subjectId: 9,
    });
    expect(exact?.name).toBe('Oakwood Y8 Maths');

    const wholeSchool = await resolveTemplate({
      schoolId: 'oakwood',
      keyStage: 'KS3',
      yearGroup: 'Year 7',
      subjectId: 13,
    });
    expect(wholeSchool?.name).toBe('Oakwood KS3');

    const elsewhere = await resolveTemplate({ schoolId: 'elmfield', keyStage: 'KS3' });
    expect(elsewhere?.name).toBe('Platform KS3');

    // A key stage nobody has a template for is not an error: the engine's tokens are the answer.
    expect(await resolveTemplate({ schoolId: 'oakwood', keyStage: 'KS5' })).toBeNull();
    expect(await templateForEngine({ schoolId: 'oakwood', keyStage: 'KS5' })).toBeUndefined();
  });

  it('hands the engine the overrides plus what the template is', async () => {
    const doc = await WorksheetTemplate.create({ ...TEMPLATE, schoolId: 'oakwood' });
    const payload = await templateForEngine({ schoolId: 'oakwood', keyStage: 'KS3' });
    expect(payload).toMatchObject({
      id: doc.id,
      name: 'Oakwood house style',
      version: 1,
      type: { bodyPt: 13 },
      show: { marks: false },
    });
  });

  it('answers the resolve route for the editor', async () => {
    await request(app)
      .post('/api/worksheet-templates')
      .set('Cookie', schoolAdmin.cookie)
      .send(TEMPLATE);

    const res = await request(app)
      .get('/api/worksheet-templates/resolve?keyStage=KS3&yearGroup=Year%208')
      .set('Cookie', schoolAdmin.cookie);
    expect(res.status).toBe(200);
    expect(res.body.template).toMatchObject({ name: 'Oakwood house style' });

    const none = await request(app)
      .get('/api/worksheet-templates/resolve?keyStage=KS5')
      .set('Cookie', schoolAdmin.cookie);
    expect(none.status).toBe(200);
    expect(none.body.template).toBeNull();
  });
});

describe('preview', () => {
  it('renders the sample sheet for a key stage with the draft template', async () => {
    engine.on('POST', '/tools/worksheet-builder/preview', () => ({
      json: { html: '<html><body>Oakwood Academy</body></html>', keyStage: 'KS3' },
    }));

    const res = await request(app)
      .post('/api/worksheet-templates/preview')
      .set('Cookie', schoolAdmin.cookie)
      .send({ keyStage: 'KS3', overrides: { brand: { name: 'Oakwood Academy' } } });

    expect(res.status).toBe(200);
    expect(res.body.html).toContain('Oakwood Academy');
    const sent = engine.requests.find((r) => r.path === '/tools/worksheet-builder/preview');
    expect(sent?.body).toMatchObject({
      keyStage: 'KS3',
      template: { brand: { name: 'Oakwood Academy' } },
    });
  });
});
