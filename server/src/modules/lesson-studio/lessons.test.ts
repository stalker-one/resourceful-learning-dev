import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { StudioClass } from './classes.js';
import { StudioLesson } from './lessonModel.js';
import { DEFAULT_SECTIONS } from './lessons.js';
import { StudioSlot } from './slotModel.js';
import { caller, fakeEngine, signIn, studioApp } from './testkit.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const TOOL = '/tools/lesson-studio';

const PLAN = {
  overview: { title: 'Equivalent fractions', learningObjectives: ['Find equivalent fractions'] },
  sequence: [{ phase: 'starter', title: 'Starter', minutes: 10, teacherDoes: 'Ask', pupilsDo: 'Answer' }],
};

const fake = fakeEngine({
  [`${TOOL}/suggest-goals`]: () => ({ goals: ['Explain why 1/2 = 2/4', 'Find equivalent fractions', 'Compare fractions'], standards: [] }),
  [`${TOOL}/shape-lesson`]: () => ({ sections: [{ phase: 'starter', title: 'Recap', minutes: 10, activity: 'Halves' }], improvements: [] }),
  [`${TOOL}/generate-lesson`]: () => ({ jobId: 'job-1', status: 'queued' }),
  '/jobs/job-1/events': () => [
    { event: 'progress', data: JSON.stringify({ stage: 'draft', percent: 10, message: 'Writing your lesson' }) },
    { event: 'done', data: JSON.stringify({ jobId: 'job-1', result: { output: { plan: PLAN, qa: [{ section: 'assessment', problem: 'p', correction: 'c' }] } } }) },
  ],
  [`${TOOL}/regenerate-section`]: (body) => ({ ...(body as { plan: object }).plan, assessment: { exitTicket: 'New ticket' } }),
  [`${TOOL}/adapt-lesson`]: () => ({
    overview: { title: 'Fractions for 8Y' },
    sequence: [
      { phase: 'starter', title: 'Warm up', minutes: 15, teacherDoes: 'Ask', pupilsDo: 'Answer' },
      { phase: 'main', title: 'Practice', minutes: 30, teacherDoes: 'Model', pupilsDo: 'Try' },
    ],
  }),
  [`${TOOL}/preview-layout`]: () => ({ blocks: [{ kind: 'heading', text: 'Equivalent fractions', level: 0, rows: [] }], truncated: false }),
  [`${TOOL}/export-lesson`]: () => ({
    filename: 'equivalent-fractions.docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    contentBase64: Buffer.from('PK fake docx').toString('base64'),
  }),
});
const call = caller(studioApp(fake.engine));
let teacher: string;
let classId: string;

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), StudioClass.deleteMany({}), StudioSlot.deleteMany({}), StudioLesson.deleteMany({})]);
  fake.calls.length = 0;
  teacher = (await signIn('teacher@lessons.test')).cookie;
  classId = (
    await call('post', '/classes', teacher).send({
      name: '9X Maths',
      subject: 'Mathematics',
      yearGroup: 'Year 9',
      duration: 50,
      needs: ['EAL'],
      supportGroups: [{ name: 'EAL', strategy: 'Sentence starters' }],
      pupils: [{ code: 'P1', groups: ['EAL'], note: 'New to English' }],
    })
  ).body.id;
});

/** The follower runs after the response; wait for it to store what it saw. */
async function until(check: () => Promise<boolean>): Promise<void> {
  for (let tries = 0; tries < 50; tries += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('timed out');
}

async function draft(extra: Record<string, unknown> = {}) {
  const made = await call('post', '/lessons', teacher).send({ classId, topic: 'Equivalent fractions', ...extra });
  expect(made.status).toBe(201);
  return made.body as { id: string; [key: string]: unknown };
}

describe('Lesson planner drafts', () => {
  it('starts from the class: subject, year, its lesson length and a Starter, Main and Plenary', async () => {
    const lesson = await draft();
    expect(lesson).toMatchObject({ className: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9', duration: 50, status: 'draft', step: 1 });
    const sections = lesson.sections as Array<{ phase: string; minutes: number }>;
    expect(sections.map((s) => s.phase)).toEqual(['starter', 'main', 'plenary']);
    expect(sections.reduce((sum, s) => sum + s.minutes, 0)).toBe(50);
    expect(DEFAULT_SECTIONS(60).reduce((sum, s) => sum + s.minutes, 0)).toBe(60);
  });

  it('refuses another teacher’s class, and a slot without a date or for another class', async () => {
    const other = (await signIn('other@lessons.test')).cookie;
    expect((await call('post', '/lessons', other).send({ classId })).status).toBe(400);
    const slot = (await call('post', '/slots', teacher).send({ kind: 'lesson', classId, day: 3, start: '09:00', end: '10:00' })).body.id;
    expect((await call('post', '/lessons', teacher).send({ classId, slotId: slot })).status).toBe(400);
    const otherClass = (await call('post', '/classes', teacher).send({ name: '8Y', subject: 'Science' })).body.id;
    expect((await call('post', '/lessons', teacher).send({ classId: otherClass, slotId: slot, date: '2026-12-09' })).status).toBe(400);
  });

  it('autosaves what changed, and only the owner sees it', async () => {
    const lesson = await draft();
    const saved = await call('patch', `/lessons/${lesson.id}`, teacher).send({ goal: 'Find equivalent fractions', resources: ['Mini whiteboards'] });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ goal: 'Find equivalent fractions', resources: ['Mini whiteboards'], topic: 'Equivalent fractions' });
    const other = (await signIn('other@lessons.test')).cookie;
    expect((await call('get', `/lessons/${lesson.id}`, other)).status).toBe(404);
    expect((await call('patch', `/lessons/${lesson.id}`, other).send({ goal: 'x' })).status).toBe(404);
    expect((await call('get', '/lessons/not-an-id', teacher)).status).toBe(404);
    expect((await call('patch', `/lessons/${lesson.id}`, teacher).send({ duration: 5 })).status).toBe(400);
  });

  it('keeps a curriculum unit or one the teacher typed, and tells the AI', async () => {
    const lesson = await draft();
    expect(lesson).toMatchObject({ unit: '', hubUnitId: null });
    const hub = await call('patch', `/lessons/${lesson.id}`, teacher).send({ unit: 'Fractions', hubUnitId: 12 });
    expect(hub.body).toMatchObject({ unit: 'Fractions', hubUnitId: 12 });
    const own = await call('patch', `/lessons/${lesson.id}`, teacher).send({ unit: 'Picasso and portraiture', hubUnitId: null, topic: 'Cubist faces', hubTopicId: null });
    expect(own.body).toMatchObject({ unit: 'Picasso and portraiture', hubUnitId: null, topic: 'Cubist faces', hubTopicId: null });
    await call('post', `/lessons/${lesson.id}/goals`, teacher).send({});
    const sent = fake.calls.at(-1)?.body as { context: Record<string, unknown> };
    expect(sent.context).toMatchObject({ unit: 'Picasso and portraiture', topic: 'Cubist faces' });
  });

  it('lists the teacher’s lessons, filtered by class and status', async () => {
    const first = await draft();
    await draft({ topic: 'Ratio' });
    await call('patch', `/lessons/${first.id}`, teacher).send({ status: 'ready' });
    const all = await call('get', '/lessons', teacher);
    expect(all.body.lessons).toHaveLength(2);
    const ready = await call('get', '/lessons?status=ready', teacher);
    expect(ready.body.lessons.map((l: { title: string }) => l.title)).toEqual(['Equivalent fractions']);
    expect((await call('get', `/lessons?classId=${classId}`, teacher)).body.lessons).toHaveLength(2);
  });
});

describe('Lesson planner AI steps', () => {
  it('suggests goals from the class profile, and needs a topic first', async () => {
    const empty = await draft({ topic: '' });
    expect((await call('post', `/lessons/${empty.id}/goals`, teacher).send({})).status).toBe(400);
    const lesson = await draft();
    await call('patch', `/lessons/${lesson.id}`, teacher).send({ standards: 'NC: use equivalent fractions' });
    const reply = await call('post', `/lessons/${lesson.id}/goals`, teacher).send({ currentGoal: 'learn fractions' });
    expect(reply.status).toBe(200);
    expect(reply.body.goals).toHaveLength(3);
    const sent = fake.calls.at(-1)?.body as { context: Record<string, unknown>; currentGoal: string };
    expect(sent.currentGoal).toBe('learn fractions');
    expect(sent.context).toMatchObject({
      subject: 'Mathematics',
      yearGroup: 'Year 9',
      className: '9X Maths',
      needs: ['EAL'],
      supportGroups: [{ name: 'EAL', strategy: 'Sentence starters' }],
      // #1302: the pupils by code, so the plan can say who gets which support.
      pupils: [{ code: 'P1', groups: ['EAL'], note: 'New to English' }],
      durationMinutes: 50,
      teacherStandards: 'NC: use equivalent fractions',
    });
  });

  it('shapes the lesson once there is a goal, then creates it as a job and stores the result', async () => {
    const lesson = await draft();
    expect((await call('post', `/lessons/${lesson.id}/shape`, teacher)).status).toBe(400);
    await call('patch', `/lessons/${lesson.id}`, teacher).send({ goal: 'Find equivalent fractions' });
    expect((await call('post', `/lessons/${lesson.id}/generate`, teacher)).status).toBe(400);

    const shaped = await call('post', `/lessons/${lesson.id}/shape`, teacher);
    expect(shaped.status).toBe(200);
    expect(shaped.body).toMatchObject({ step: 2, shape: { sections: [{ title: 'Recap' }] } });

    const started = await call('post', `/lessons/${lesson.id}/generate`, teacher);
    expect(started.status).toBe(202);
    expect(started.body.generation.state).toBe('running');
    await until(async () => Boolean((await StudioLesson.findById(lesson.id).lean())?.plan));

    const done = await call('get', `/lessons/${lesson.id}`, teacher);
    expect(done.body).toMatchObject({ step: 3, title: 'Equivalent fractions', hasPlan: true, generation: { state: 'idle' } });
    expect(done.body.qa).toHaveLength(1);

    // Finished: the events route answers with one terminal event carrying the lesson.
    const events = await call('get', `/lessons/${lesson.id}/events`, teacher);
    expect(events.text).toContain('event: ready');

    const rewritten = await call('post', `/lessons/${lesson.id}/regenerate`, teacher).send({ section: 'assessment', instructions: 'Harder' });
    expect(rewritten.status).toBe(200);
    expect(rewritten.body.plan).toMatchObject({ overview: { title: 'Equivalent fractions' }, assessment: { exitTicket: 'New ticket' } });
    expect((await call('post', `/lessons/${lesson.id}/regenerate`, teacher).send({ section: 'everything' })).status).toBe(400);
  });
});

describe('Detail for each part (#1269)', () => {
  it('saves the words and timed breakdown asked of a part, and sends them to shaping and writing', async () => {
    const lesson = await draft();
    const sections = lesson.sections.map((section: { phase: string }) => (section.phase === 'main' ? { ...section, words: 300, breakdown: 'every-5' } : section));
    const saved = await call('patch', `/lessons/${lesson.id}`, teacher).send({ goal: 'Find equivalent fractions', sections });
    expect(saved.status).toBe(200);
    expect(saved.body.sections[1]).toMatchObject({ phase: 'main', words: 300, breakdown: 'every-5' });
    expect(saved.body.sections[0]).toMatchObject({ words: 0, breakdown: '' });
    const bad = await call('patch', `/lessons/${lesson.id}`, teacher).send({ sections: [{ ...sections[1], breakdown: 'hourly' }] });
    expect(bad.status).toBe(400);
    // #1302: a target length up to 5,000 words.
    expect((await call('patch', `/lessons/${lesson.id}`, teacher).send({ sections: [{ ...sections[1], words: 5001 }] })).status).toBe(400);
    const long = await call('patch', `/lessons/${lesson.id}`, teacher).send({ sections: sections.map((s: { phase: string }) => (s.phase === 'main' ? { ...s, words: 5000 } : s)) });
    expect(long.body.sections[1].words).toBe(5000);
    await call('patch', `/lessons/${lesson.id}`, teacher).send({ sections }).expect(200);

    fake.calls.length = 0;
    await call('post', `/lessons/${lesson.id}/shape`, teacher).expect(200);
    expect((fake.calls[0].body as { sections: unknown[] }).sections[1]).toMatchObject({ words: 300, breakdown: 'every-5' });
    await call('post', `/lessons/${lesson.id}/generate`, teacher).expect(202);
    const sent = fake.calls.find((c) => c.path.endsWith('/generate-lesson'))?.body as { sections: unknown[] };
    expect(sent.sections[1]).toMatchObject({ phase: 'main', words: 300, breakdown: 'every-5' });
    await until(async () => Boolean((await StudioLesson.findById(lesson.id).lean())?.plan));
  });
});

describe('Lessons and the timetable', () => {
  it('shows the lesson on its slot and date, keeps it when the slot goes, and goes with its class', async () => {
    // 2026-12-09 is a Wednesday.
    const slot = (await call('post', '/slots', teacher).send({ kind: 'lesson', classId, day: 3, start: '09:00', end: '10:00' })).body.id;
    const lesson = await draft({ slotId: slot, date: '2026-12-09' });
    const week = await call('get', '/timetable?from=2026-12-07&to=2026-12-13', teacher);
    expect(week.body.occurrences[0]).toMatchObject({ slotId: slot, date: '2026-12-09', lessonId: lesson.id, status: 'draft' });

    await call('patch', `/lessons/${lesson.id}`, teacher).send({ status: 'ready' });
    const ready = await call('get', '/timetable?from=2026-12-07&to=2026-12-13', teacher);
    expect(ready.body.occurrences[0].status).toBe('ready');

    await call('delete', `/slots/${slot}`, teacher);
    expect((await call('get', `/lessons/${lesson.id}`, teacher)).body.slotId).toBe('');

    await call('delete', `/classes/${classId}`, teacher);
    expect(await StudioLesson.countDocuments({})).toBe(0);
  });

  it('deletes one lesson', async () => {
    const lesson = await draft();
    expect((await call('delete', `/lessons/${lesson.id}`, teacher)).status).toBe(204);
    expect((await call('delete', `/lessons/${lesson.id}`, teacher)).status).toBe(404);
  });
});

describe('My Lessons', () => {
  async function planned() {
    const lesson = await draft();
    await StudioLesson.updateOne({ _id: lesson.id }, { $set: { goal: 'Find equivalent fractions', plan: PLAN, status: 'ready', favourite: true } });
    return lesson;
  }

  it('lists active, archived or all lessons', async () => {
    const kept = await planned();
    const archived = await draft({ topic: 'Ratio' });
    await call('patch', `/lessons/${archived.id}`, teacher).send({ archived: true }).expect(200);
    const active = await call('get', '/lessons', teacher);
    expect(active.body.lessons.map((l: { id: string }) => l.id)).toEqual([kept.id]);
    const old = await call('get', '/lessons?view=archived', teacher);
    expect(old.body.lessons.map((l: { id: string }) => l.id)).toEqual([archived.id]);
    expect((await call('get', '/lessons?view=all', teacher)).body.lessons).toHaveLength(2);
    expect((await call('get', '/lessons?view=old', teacher)).status).toBe(400);
  });

  it('duplicates a lesson as an unlinked draft with its plan', async () => {
    const lesson = await planned();
    const copy = await call('post', `/lessons/${lesson.id}/duplicate`, teacher);
    expect(copy.status).toBe(201);
    expect(copy.body).toMatchObject({
      title: 'Equivalent fractions (copy)',
      status: 'draft',
      favourite: false,
      slotId: '',
      date: '',
      goal: 'Find equivalent fractions',
      className: '9X Maths',
      hasPlan: true,
    });
    expect(copy.body.id).not.toBe(lesson.id);
  });

  it('adapts a lesson for another class with that class’s profile and length', async () => {
    const lesson = await planned();
    const other = (
      await call('post', '/classes', teacher).send({ name: '8Y Maths', subject: 'Mathematics', yearGroup: 'Year 8', duration: 45, needs: ['Dyslexia'] })
    ).body.id as string;
    const adapted = await call('post', `/lessons/${lesson.id}/adapt`, teacher).send({ classId: other });
    expect(adapted.status).toBe(201);
    expect(adapted.body).toMatchObject({ classId: other, className: '8Y Maths', yearGroup: 'Year 8', duration: 45, status: 'draft', step: 3, title: 'Fractions for 8Y' });
    expect(adapted.body.sections.map((s: { title: string }) => s.title)).toEqual(['Warm up', 'Practice']);
    const sent = fake.calls.find((c) => c.path === `${TOOL}/adapt-lesson`)?.body as { context: Record<string, unknown>; sourceClass: string };
    expect(sent.context).toMatchObject({ className: '8Y Maths', yearGroup: 'Year 8', durationMinutes: 45, needs: ['Dyslexia'] });
    expect(sent.sourceClass).toBe('9X Maths');

    expect((await call('post', `/lessons/${lesson.id}/adapt`, teacher).send({ classId })).status).toBe(400);
    const empty = await draft({ topic: 'Ratio' });
    expect((await call('post', `/lessons/${empty.id}/adapt`, teacher).send({ classId: other })).status).toBe(400);
  });

  it('downloads the lesson as a Word file with the teacher’s details', async () => {
    const lesson = await planned();
    await call('put', '/profile', teacher)
      .send({ schoolName: 'Hillside School', country: 'United Kingdom', curriculumKind: 'other', curriculumName: 'Own', timezone: 'Europe/London', paperSize: 'Letter', defaultDuration: 60, planningLayout: 'standard', defaultTemplateId: '' })
      .expect(200);
    const file = await call('get', `/lessons/${lesson.id}/download`, teacher)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('wordprocessingml');
    expect(file.headers['content-disposition']).toBe('attachment; filename="equivalent-fractions.docx"');
    expect(Buffer.from(file.body as Buffer).toString()).toBe('PK fake docx');
    const sent = fake.calls.find((c) => c.path === `${TOOL}/export-lesson`)?.body as { meta: Record<string, unknown> };
    expect(sent.meta).toMatchObject({ title: 'Equivalent fractions', className: '9X Maths', schoolName: 'Hillside School', paperSize: 'Letter', durationMinutes: 50 });

    const empty = await draft({ topic: 'Ratio' });
    expect((await call('get', `/lessons/${empty.id}/download`, teacher)).status).toBe(400);
  });

  it('keeps the teacher’s output format and downloads in the format asked for (#1304)', async () => {
    const lesson = await planned();
    expect((await call('get', `/lessons/${lesson.id}`, teacher)).body.outputFormat).toBe('docx');
    const saved = await call('patch', `/lessons/${lesson.id}`, teacher).send({ outputFormat: 'pptx' });
    expect(saved.status).toBe(200);
    expect(saved.body.outputFormat).toBe('pptx');
    expect((await call('patch', `/lessons/${lesson.id}`, teacher).send({ outputFormat: 'odt' })).status).toBe(400);

    expect((await call('get', `/lessons/${lesson.id}/download?format=pdf&layout=quick-daily`, teacher)).status).toBe(200);
    const sent = fake.calls.filter((c) => c.path === `${TOOL}/export-lesson`).at(-1)?.body as { format: string; layout: string };
    expect(sent).toMatchObject({ format: 'pdf', layout: 'quick-daily' });
    expect((await call('get', `/lessons/${lesson.id}/download?format=odt`, teacher)).status).toBe(400);
    await call('get', `/lessons/${lesson.id}/download`, teacher);
    expect((fake.calls.filter((c) => c.path === `${TOOL}/export-lesson`).at(-1)?.body as { format: string }).format).toBe('docx');
  });

  it('shows the saved lesson in a layout without a download (#1285)', async () => {
    const lesson = await planned();
    const shown = await call('get', `/lessons/${lesson.id}/preview?layout=adaptive`, teacher);
    expect(shown.status).toBe(200);
    expect(shown.body).toMatchObject({ layout: 'adaptive', truncated: false, blocks: [{ kind: 'heading', text: 'Equivalent fractions' }] });
    const sent = fake.calls.find((c) => c.path === `${TOOL}/preview-layout`)?.body as { layout: string; meta: Record<string, unknown>; plan: unknown };
    expect(sent.layout).toBe('adaptive');
    expect(sent.meta).toMatchObject({ title: 'Equivalent fractions', className: '9X Maths' });
    expect(sent.plan).toBeTruthy();

    expect((await call('get', `/lessons/${lesson.id}/preview?layout=nope`, teacher)).status).toBe(400);
    const empty = await draft({ topic: 'Ratio' });
    expect((await call('get', `/lessons/${empty.id}/preview`, teacher)).status).toBe(400);
  });

  it('keeps other teachers out', async () => {
    const lesson = await planned();
    const other = (await signIn('other@lessons.test')).cookie;
    expect((await call('post', `/lessons/${lesson.id}/duplicate`, other)).status).toBe(404);
    expect((await call('get', `/lessons/${lesson.id}/download`, other)).status).toBe(404);
    expect((await call('get', `/lessons/${lesson.id}/preview`, other)).status).toBe(404);
    expect((await call('post', `/lessons/${lesson.id}/adapt`, other).send({ classId })).status).toBe(404);
  });
});
