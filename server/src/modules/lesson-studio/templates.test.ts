import mongoose from 'mongoose';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { StudioClass } from './classes.js';
import { StudioLesson } from './lessonModel.js';
import { StudioProfile } from './profile.js';
import { StudioSchoolSettings, StudioTemplate } from './templateModel.js';
import { caller, fakeEngine, signIn, studioApp } from './testkit.js';
import { LONG_FIELD_CHARS, capOf } from './templates.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const TOOL = '/tools/lesson-studio';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const PLAN = {
  overview: { title: 'Equivalent fractions', learningObjectives: ['Find equivalent fractions'] },
  sequence: [{ phase: 'starter', title: 'Starter', minutes: 10, teacherDoes: 'Ask', pupilsDo: 'Answer' }],
};

const SLOTS = [
  { id: 't0r0c0', location: 'Table 1', original: 'Teacher', role: 'fixed', field: null, maxChars: 200 },
  { id: 't0r0c1', location: 'Table 1', original: '', role: 'field', field: 'teacher', label: 'Teacher', maxChars: 1200, needsConfirmation: true },
  { id: 't0r1c1', location: 'Table 1', original: 'Big Question', role: 'field', field: 'big_question', label: 'Big Question', maxChars: 1200 },
];

const fake = fakeEngine({
  [`${TOOL}/analyse-template`]: () => ({ slots: SLOTS, summary: 'A blank plan.', sections: ['Details'], repeatableSlides: [], slideCount: 0 }),
  [`${TOOL}/fill-template`]: () => ({
    values: [
      { id: 't0r0c1', text: 'Jordan Patel', aiSuggested: false },
      { id: 't0r1c1', text: 'Why is 1/2 the same as 2/4?', aiSuggested: false },
    ],
    copies: [],
    issues: [],
  }),
  [`${TOOL}/render-template`]: () => ({ filename: 'equivalent-fractions.docx', mime: DOCX, contentBase64: Buffer.from('PK filled').toString('base64') }),
  [`${TOOL}/export-lesson`]: () => ({ filename: 'lesson.docx', mime: DOCX, contentBase64: Buffer.from('PK built in').toString('base64') }),
  [`${TOOL}/preview-layout`]: () => ({ blocks: [{ kind: 'heading', text: 'Equivalent fractions', level: 0, rows: [] }], truncated: false }),
  [`${TOOL}/preview-template`]: () => ({ blocks: [{ kind: 'table', text: '', level: 0, rows: [['Teacher', '']] }], truncated: false }),
  [`${TOOL}/read-example`]: () => ({ text: '## Starter\nPairs read the model poem and underline the imagery.', chars: 58, truncated: false }),
});
const call = caller(studioApp(fake.engine));
const WORD = Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.alloc(64)]);

let teacher: { cookie: string; id: string };

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    StudioClass.deleteMany({}),
    StudioLesson.deleteMany({}),
    StudioTemplate.deleteMany({}),
    StudioSchoolSettings.deleteMany({}),
    StudioProfile.deleteMany({}),
    mongoose.connection.collection('schoolteachers').deleteMany({}),
  ]);
  fake.calls.length = 0;
  teacher = await signIn('teacher@templates.test', { name: 'Jordan Patel' });
});

const binary = (res: NodeJS.ReadableStream, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

async function upload(cookie = teacher.cookie, name = 'Repton plan.docx', body: Buffer = WORD) {
  return call('post', '/templates', cookie).attach('file', body, { filename: name, contentType: DOCX });
}

async function readyTemplate(cookie = teacher.cookie, name = 'Repton plan.docx') {
  const made = name.endsWith('.pptx')
    ? await call('post', '/templates', cookie).attach('file', WORD, { filename: name, contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
    : await upload(cookie, name);
  expect(made.status).toBe(201);
  await call('patch', `/templates/${made.body.id}`, cookie).send({ status: 'ready' }).expect(200);
  return made.body.id as string;
}

async function plannedLesson() {
  const classId = (await call('post', '/classes', teacher.cookie).send({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9' })).body.id;
  const lesson = (await call('post', '/lessons', teacher.cookie).send({ classId, topic: 'Equivalent fractions' })).body;
  await StudioLesson.updateOne({ _id: lesson.id }, { $set: { plan: PLAN, goal: 'Find equivalent fractions' } });
  return lesson.id as string;
}

describe('Templates', () => {
  it('lists the six built-in layouts with the detailed plan as the platform default', async () => {
    const list = await call('get', '/templates', teacher.cookie);
    expect(list.status).toBe(200);
    expect(list.body.builtIn.map((t: { name: string }) => t.name)).toEqual([
      'Quick Daily Plan',
      'Detailed Teaching Plan',
      'Guided Planning & Mentoring',
      'Adaptive Teaching Plan',
      'Practical, Enquiry & Discussion',
      'Lesson Sequence Plan',
    ]);
    expect(list.body).toMatchObject({ templates: [], defaultId: 'builtin:detailed', schoolDefaultId: '', canManageSchool: false });
    // Each card names the sections its Word file has (#1262).
    expect(list.body.builtIn[0].sections).toEqual(['Lesson details', 'Learning objectives', 'Success criteria', 'The lesson', 'Resources', 'Exit ticket']);
  });

  it('previews a built-in layout with the sample lesson, and an upload as it was read', async () => {
    const layout = await call('get', '/templates/builtin/adaptive/preview', teacher.cookie);
    expect(layout.status).toBe(200);
    expect(layout.body).toMatchObject({ template: { id: 'builtin:adaptive' }, blocks: [{ kind: 'heading', text: 'Equivalent fractions' }] });
    expect(fake.calls[0]).toMatchObject({ path: `${TOOL}/preview-layout`, body: { layout: 'adaptive' } });
    expect((await call('get', '/templates/builtin/nonsense/preview', teacher.cookie)).status).toBe(404);

    const id = (await upload()).body.id;
    const preview = await call('get', `/templates/${id}/preview`, teacher.cookie);
    expect(preview.body.blocks[0].rows).toEqual([['Teacher', '']]);
    const sent = fake.calls.at(-1)?.body as { kind: string; contentBase64: string };
    expect(Buffer.from(sent.contentBase64, 'base64').equals(WORD)).toBe(true);

    const original = await call('get', `/templates/${id}/file`, teacher.cookie).buffer(true).parse(binary);
    expect(original.status).toBe(200);
    expect(original.headers['content-type']).toBe(DOCX);
    expect(original.headers['content-disposition']).toBe('attachment; filename="Reptonplan.docx"');
    expect((original.body as Buffer).equals(WORD)).toBe(true);

    const stranger = await signIn('stranger@templates.test');
    expect((await call('get', `/templates/${id}/preview`, stranger.cookie)).status).toBe(404);
    expect((await call('get', `/templates/${id}/file`, stranger.cookie)).status).toBe(404);
  });

  it('keeps an example plan as text and fills to its standard, with roomier Word fields', async () => {
    const id = await readyTemplate();
    expect((await call('post', `/templates/${id}/example`, teacher.cookie)).body.code).toBe('TEMPLATE_NO_FILE');
    const pdf = await call('post', `/templates/${id}/example`, teacher.cookie).attach('file', WORD, { filename: 'plan.pdf', contentType: 'application/pdf' });
    expect(pdf.body.code).toBe('TEMPLATE_FILE_TYPE');

    const added = await call('post', `/templates/${id}/example`, teacher.cookie).attach('file', WORD, { filename: 'Y9B poem lesson.docx', contentType: DOCX });
    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({
      hasExample: true,
      example: { filename: 'Y9B poem lesson.docx', kind: 'docx', chars: 58, truncated: false, excerpt: '## Starter\nPairs read the model poem and underline the imagery.' },
    });
    expect(added.body.example).not.toHaveProperty('text');
    expect((await call('get', '/templates', teacher.cookie)).body.templates[0].hasExample).toBe(true);

    const lessonId = await plannedLesson();
    fake.calls.length = 0;
    const filled = await call('post', `/lessons/${lessonId}/fill`, teacher.cookie).send({ templateId: id });
    expect(filled.status).toBe(200);
    const sent = fake.calls[0].body as { example: string; slots: Array<{ id: string; maxChars: number }> };
    expect(sent.example).toContain('Pairs read the model poem');
    // A large Word box has room for a whole main part (#1269); the fixed label keeps its limit.
    expect(sent.slots.find((slot) => slot.id === 't0r1c1')?.maxChars).toBe(4000);
    expect(sent.slots.find((slot) => slot.id === 't0r0c0')?.maxChars).toBe(200);
    expect(filled.body.values.find((value: { id: string }) => value.id === 't0r1c1').maxChars).toBe(4000);

    const stranger = await signIn('stranger@templates.test');
    expect((await call('delete', `/templates/${id}/example`, stranger.cookie)).status).toBe(404);
    const removed = await call('delete', `/templates/${id}/example`, teacher.cookie);
    expect(removed.body).toMatchObject({ hasExample: false, example: null });
    fake.calls.length = 0;
    await call('post', `/lessons/${lessonId}/fill`, teacher.cookie).send({ templateId: id }).expect(200);
    expect(fake.calls[0].body).toMatchObject({ example: '' });
    // A large Word box keeps room for a whole timed main part, example or not (#1269).
    expect((fake.calls[0].body as { slots: Array<{ id: string; maxChars: number }> }).slots[2].maxChars).toBe(4000);
  });

  it('gives a large Word box room for a long main part, and a slide box only its own room', () => {
    const field = (maxChars: number) => ({ maxChars, role: 'field' as const });
    expect(capOf({ kind: 'docx', example: null }, field(1200))).toBe(LONG_FIELD_CHARS);
    expect(capOf({ kind: 'docx', example: null }, field(300))).toBe(300);
    expect(capOf({ kind: 'docx', example: { text: 'x' } as never }, field(300))).toBe(2000);
    expect(capOf({ kind: 'pptx', example: null }, field(1200))).toBe(1200);
    expect(capOf({ kind: 'docx', example: null }, { maxChars: 1200, role: 'fixed' })).toBe(1200);
  });

  it('checks an upload’s type, bytes and size before the engine reads it', async () => {
    expect((await call('post', '/templates', teacher.cookie)).body.code).toBe('TEMPLATE_NO_FILE');
    expect((await upload(teacher.cookie, 'plan.pdf')).body.code).toBe('TEMPLATE_FILE_TYPE');
    expect((await upload(teacher.cookie, 'plan.docx', Buffer.from('not a zip'))).body.code).toBe('TEMPLATE_FILE_TYPE');
    const wrongType = await call('post', '/templates', teacher.cookie).attach('file', WORD, { filename: 'plan.docx', contentType: 'text/html' });
    expect(wrongType.body.code).toBe('TEMPLATE_FILE_TYPE');
    const huge = await upload(teacher.cookie, 'plan.docx', Buffer.concat([WORD, Buffer.alloc(10 * 1024 * 1024)]));
    expect(huge.body.code).toBe('TEMPLATE_TOO_LARGE');
    expect(fake.calls).toHaveLength(0);
  });

  it('saves an upload as a draft with what the engine found, never sending the file back', async () => {
    const made = await upload();
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ name: 'Repton plan', kind: 'docx', status: 'draft', scope: 'mine', mine: true, fieldCount: 2, toCheck: 1 });
    expect(made.body.slots).toHaveLength(3);
    expect(made.body).not.toHaveProperty('file');
    const sent = fake.calls[0].body as { kind: string; contentBase64: string };
    expect(sent.kind).toBe('docx');
    expect(Buffer.from(sent.contentBase64, 'base64').equals(WORD)).toBe(true);
    expect((await call('get', `/templates/${made.body.id}`, teacher.cookie)).body.summary).toBe('A blank plan.');
  });

  it('lets the teacher confirm the fields, and needs one before it is ready', async () => {
    const id = (await upload()).body.id;
    const edited = await call('patch', `/templates/${id}`, teacher.cookie).send({
      name: 'Our plan',
      slots: [
        { id: 't0r0c1', role: 'field', field: 'teacher', label: 'Teacher name', mode: 'replace' },
        { id: 't0r1c1', role: 'fixed' },
      ],
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ name: 'Our plan', fieldCount: 1, toCheck: 0 });
    expect(edited.body.slots[1]).toMatchObject({ label: 'Teacher name', needsConfirmation: false });

    await call('patch', `/templates/${id}`, teacher.cookie).send({ slots: [{ id: 't0r0c1', role: 'fixed' }] }).expect(200);
    expect((await call('patch', `/templates/${id}`, teacher.cookie).send({ status: 'ready' })).body.code).toBe('TEMPLATE_NO_FIELDS');
    expect((await call('patch', `/templates/${id}`, teacher.cookie).send({ scope: 'school' })).status).toBe(403);
  });

  it('fills a sample from the teacher’s latest lesson, or the sample lesson when there is none', async () => {
    const id = (await upload()).body.id;
    const first = await call('post', `/templates/${id}/sample`, teacher.cookie).send({});
    expect(first.status).toBe(200);
    expect(first.body.lesson).toBeNull();
    expect((fake.calls.at(-1)?.body as { meta: { title: string } }).meta.title).toContain('Impressionism');

    const lessonId = await plannedLesson();
    const second = await call('post', `/templates/${id}/sample`, teacher.cookie).send({});
    expect(second.body.lesson).toEqual({ id: lessonId, title: 'Equivalent fractions' });
    expect(second.body.values).toHaveLength(2);
    const sent = fake.calls.at(-1)?.body as { meta: Record<string, unknown>; context: Record<string, unknown>; slots: unknown[] };
    expect(sent.meta).toMatchObject({ title: 'Equivalent fractions', teacherName: 'Jordan Patel', className: '9X Maths' });
    expect(sent.context).toMatchObject({ className: '9X Maths', topic: 'Equivalent fractions' });
    expect(sent.slots).toHaveLength(3);

    const file = await call('post', `/templates/${id}/sample-file`, teacher.cookie)
      .send({ values: second.body.values, copies: [] })
      .buffer(true)
      .parse(binary);
    expect(file.status).toBe(200);
    expect(Buffer.from(file.body as Buffer).toString()).toBe('PK filled');
    const render = fake.calls.at(-1)?.body as { file: { contentBase64: string; kind: string } };
    expect(Buffer.from(render.file.contentBase64, 'base64').equals(WORD)).toBe(true);
  });

  it('fills a lesson for checking, then downloads the school’s file with the checked text', async () => {
    const id = await readyTemplate();
    const lessonId = await plannedLesson();
    const filled = await call('post', `/lessons/${lessonId}/fill`, teacher.cookie).send({ templateId: id });
    expect(filled.status).toBe(200);
    expect(filled.body.template).toMatchObject({ id, kind: 'docx' });
    expect(filled.body.values[0]).toMatchObject({ id: 't0r0c1', label: 'Teacher', field: 'teacher', copy: false });

    const file = await call('post', `/lessons/${lessonId}/export`, teacher.cookie)
      .send({ templateId: id, values: [{ id: 't0r1c1', text: 'Edited by the teacher' }], copies: [] })
      .buffer(true)
      .parse(binary);
    expect(file.status).toBe(200);
    expect(file.headers['content-disposition']).toBe('attachment; filename="equivalent-fractions.docx"');
    const sent = fake.calls.at(-1)?.body as { values: unknown[]; filename: string };
    expect(sent.values).toEqual([{ id: 't0r1c1', text: 'Edited by the teacher' }]);
    expect(sent.filename).toBe('Equivalent fractions');

    const draft = (await upload()).body.id;
    expect((await call('post', `/lessons/${lessonId}/fill`, teacher.cookie).send({ templateId: draft })).body.code).toBe('TEMPLATE_NOT_READY');
    expect((await call('post', `/lessons/${lessonId}/fill`, teacher.cookie).send({ templateId: 'nope' })).status).toBe(404);
  });

  it('uses the teacher’s chosen default, and a built-in default sets the plain download’s layout', async () => {
    const lessonId = await plannedLesson();
    const chosen = await call('put', '/templates/default', teacher.cookie).send({ templateId: 'builtin:quick-daily' });
    expect(chosen.body.defaultId).toBe('builtin:quick-daily');
    await call('get', `/lessons/${lessonId}/download`, teacher.cookie).buffer(true).parse(binary).expect(200);
    expect((fake.calls.at(-1)?.body as { layout: string }).layout).toBe('quick-daily');
    await call('get', `/lessons/${lessonId}/download?layout=adaptive`, teacher.cookie).buffer(true).parse(binary).expect(200);
    expect((fake.calls.at(-1)?.body as { layout: string }).layout).toBe('adaptive');

    const draft = (await upload()).body.id;
    expect((await call('put', '/templates/default', teacher.cookie).send({ templateId: draft })).body.code).toBe('TEMPLATE_NOT_READY');
    const id = await readyTemplate();
    await call('put', '/templates/default', teacher.cookie).send({ templateId: id }).expect(200);
    expect((await call('get', '/templates', teacher.cookie)).body.defaultId).toBe(id);
    await call('delete', `/templates/${id}`, teacher.cookie).expect(204);
    expect((await call('get', '/templates', teacher.cookie)).body.defaultId).toBe('builtin:detailed');
  });

  it('keeps a Word default and a slides default apart (#1319)', async () => {
    const word = await readyTemplate(teacher.cookie, 'Repton plan.docx');
    const deck = await readyTemplate(teacher.cookie, 'SRS master.pptx');
    expect((await call('get', '/templates', teacher.cookie)).body).toMatchObject({ defaultId: 'builtin:detailed', slidesDefaultId: '' });
    await call('put', '/templates/default', teacher.cookie).send({ templateId: word }).expect(200);
    const both = await call('put', '/templates/default', teacher.cookie).send({ templateId: deck });
    expect(both.body).toMatchObject({ defaultId: word, slidesDefaultId: deck });
    // A built-in layout replaces only the Word default; LessonStudio slides clear only the slides one.
    await call('put', '/templates/default', teacher.cookie).send({ templateId: 'builtin:adaptive' }).expect(200);
    expect((await call('get', '/templates', teacher.cookie)).body).toMatchObject({ defaultId: 'builtin:adaptive', slidesDefaultId: deck });
    const back = await call('put', '/templates/default', teacher.cookie).send({ templateId: 'builtin:slides' });
    expect(back.body).toMatchObject({ defaultId: 'builtin:adaptive', slidesDefaultId: '' });
    // A deck saved as the only default before #1319 is read as the slides default, then moved.
    await StudioProfile.updateOne({ ownerId: teacher.id }, { $set: { defaultTemplateId: deck } });
    expect((await call('get', '/templates', teacher.cookie)).body).toMatchObject({ defaultId: 'builtin:detailed', slidesDefaultId: deck });
    await call('put', '/templates/default', teacher.cookie).send({ templateId: deck }).expect(200);
    const profile = await StudioProfile.findOne({ ownerId: teacher.id }).lean();
    expect(profile).toMatchObject({ defaultTemplateId: '', defaultSlidesTemplateId: deck });
    await call('delete', `/templates/${deck}`, teacher.cookie).expect(204);
    expect((await call('get', '/templates', teacher.cookie)).body.slidesDefaultId).toBe('');
  });

  it('shares a school admin’s template and default with the teachers they linked, and no one else', async () => {
    const admin = await signIn('admin@templates.test', { role: 'school_admin' });
    const id = await readyTemplate(admin.cookie);
    expect((await call('put', '/templates/default', teacher.cookie).send({ templateId: id, scope: 'school' })).status).toBe(404);
    expect((await call('put', '/templates/default', admin.cookie).send({ templateId: id, scope: 'school' })).body.code).toBe('TEMPLATE_NOT_SHARED');
    await call('patch', `/templates/${id}`, admin.cookie).send({ scope: 'school' }).expect(200);
    const set = await call('put', '/templates/default', admin.cookie).send({ templateId: id, scope: 'school' });
    expect(set.body).toMatchObject({ schoolDefaultId: id });
    expect((await call('get', '/templates', admin.cookie)).body.canManageSchool).toBe(true);

    // Not linked yet: the teacher sees neither the template nor the school default.
    expect((await call('get', '/templates', teacher.cookie)).body).toMatchObject({ templates: [], defaultId: 'builtin:detailed' });
    await mongoose.connection.collection('schoolteachers').insertOne({
      adminId: new mongoose.Types.ObjectId(admin.id),
      teacherId: new mongoose.Types.ObjectId(teacher.id),
      createdAt: new Date(),
    });
    const linked = await call('get', '/templates', teacher.cookie);
    expect(linked.body.templates).toHaveLength(1);
    expect(linked.body.templates[0]).toMatchObject({ id, scope: 'school', mine: false });
    expect(linked.body).toMatchObject({ defaultId: id, schoolDefaultId: id, canManageSchool: false });
    // Shared is read-only for teachers; their own choice still wins.
    expect((await call('patch', `/templates/${id}`, teacher.cookie).send({ name: 'Mine now' })).status).toBe(403);
    expect((await call('delete', `/templates/${id}`, teacher.cookie)).status).toBe(403);
    await call('put', '/templates/default', teacher.cookie).send({ templateId: 'builtin:adaptive' }).expect(200);
    expect((await call('get', '/templates', teacher.cookie)).body.defaultId).toBe('builtin:adaptive');

    const stranger = await signIn('stranger@templates.test');
    expect((await call('get', `/templates/${id}`, stranger.cookie)).status).toBe(404);
  });
});
