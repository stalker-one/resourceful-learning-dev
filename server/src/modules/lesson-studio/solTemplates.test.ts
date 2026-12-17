import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { StudioClass } from './classes.js';
import { StudioProfile } from './profile.js';
import { StudioScheme } from './schemeModel.js';
import { schemeRows, weekDates } from './schemes.js';
import { StudioSolTemplate } from './solTemplateModel.js';
import { caller, fakeEngine, signIn, studioApp } from './testkit.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const TOOL = '/tools/lesson-studio';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const WORD = Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.alloc(64)]);

const COLUMNS = [
  { index: 0, header: 'Week', field: 'week' },
  { index: 1, header: 'Unit', field: 'unit' },
  { index: 2, header: 'Learning objective', field: 'objective' },
  { index: 3, header: 'Notes', field: null },
];

const week = (number: number) => ({
  number,
  unit: 'Fractions',
  topic: `Topic ${number}`,
  objective: 'Find equivalent fractions',
  lessons: ['Scaling fractions', 'Simplifying fractions'],
  assessment: 'Exit quiz',
  support: 'Sentence starters',
  standards: [{ code: 'MA3.1', text: 'Use equivalent fractions', aiSuggested: true }],
});

const fake = fakeEngine({
  [`${TOOL}/analyse-sol-template`]: () => ({ tableIndex: 1, headerRow: 0, columns: COLUMNS, tableCount: 2 }),
  [`${TOOL}/preview-template`]: () => ({ blocks: [{ kind: 'table', text: '', level: 0, rows: [['Week', 'Unit']] }], truncated: false }),
  [`${TOOL}/render-sol-template`]: () => ({ filename: 'fractions.docx', mime: DOCX, contentBase64: Buffer.from('PK school sol').toString('base64') }),
  [`${TOOL}/export-scheme`]: () => ({ filename: 'fractions.docx', mime: DOCX, contentBase64: Buffer.from('PK standard').toString('base64') }),
  [`${TOOL}/plan-scheme`]: () => ({ overview: 'Fractions first.', weeks: [week(1), week(2)] }),
});
const call = caller(studioApp(fake.engine));
let teacher: string;
let classId: string;

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), StudioClass.deleteMany({}), StudioScheme.deleteMany({}), StudioSolTemplate.deleteMany({}), StudioProfile.deleteMany({})]);
  fake.calls.length = 0;
  teacher = (await signIn('teacher@sol.test')).cookie;
  classId = (await call('post', '/classes', teacher).send({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9', duration: 50 })).body.id;
});

const binary = (res: NodeJS.ReadableStream, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

const upload = (cookie = teacher, name = 'Science SOL.docx', body: Buffer = WORD) =>
  call('post', '/sol-templates', cookie).attach('file', body, { filename: name, contentType: DOCX });

async function plannedScheme() {
  const made = await call('post', '/schemes', teacher).send({
    classId,
    title: 'Fractions',
    layout: 'term-overview',
    units: [{ title: 'Fractions', topics: [] }],
    weekCount: 2,
    lessonsPerWeek: 2,
    startDate: '2027-01-04',
  });
  expect(made.status).toBe(201);
  expect((await call('post', `/schemes/${made.body.id}/generate`, teacher)).status).toBe(200);
  return made.body.id as string;
}

describe('Scheme of learning templates (#1267)', () => {
  it('uploads a Word SOL, keeps the matched columns, previews, downloads and deletes it', async () => {
    const made = await upload();
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ name: 'Science SOL', filename: 'Science SOL.docx', filled: 3 });
    expect(made.body.columns.map((column: { field: string | null }) => column.field)).toEqual(['week', 'unit', 'objective', null]);
    expect(made.body).not.toHaveProperty('file');
    const sent = fake.calls.find((item) => item.path === `${TOOL}/analyse-sol-template`)?.body as { kind: string; contentBase64: string };
    expect(sent.kind).toBe('docx');
    expect(Buffer.from(sent.contentBase64, 'base64').equals(WORD)).toBe(true);

    const list = await call('get', '/sol-templates', teacher);
    expect(list.body.templates).toHaveLength(1);
    expect((await call('get', `/sol-templates/${made.body.id}/preview`, teacher)).body.blocks[0].rows[0]).toEqual(['Week', 'Unit']);
    const original = await call('get', `/sol-templates/${made.body.id}/file`, teacher).buffer(true).parse(binary);
    expect(original.headers['content-disposition']).toContain('ScienceSOL.docx');
    expect((original.body as Buffer).equals(WORD)).toBe(true);

    const other = (await signIn('other@sol.test')).cookie;
    expect((await call('get', '/sol-templates', other)).body.templates).toHaveLength(0);
    expect((await call('delete', `/sol-templates/${made.body.id}`, other)).status).toBe(404);
    expect((await call('delete', `/sol-templates/${made.body.id}`, teacher)).status).toBe(204);
    expect(await StudioSolTemplate.countDocuments({})).toBe(0);
  });

  it('refuses a file that is not Word, and no file', async () => {
    expect((await upload(teacher, 'deck.pptx')).status).toBe(400);
    expect((await upload(teacher, 'notes.txt', Buffer.from('hello'))).status).toBe(400);
    expect((await call('post', '/sol-templates', teacher)).status).toBe(400);
  });

  it('downloads a scheme in the standard layout with the class details and week dates', async () => {
    const id = await plannedScheme();
    const file = await call('post', `/schemes/${id}/download`, teacher).send({}).buffer(true).parse(binary);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe(DOCX);
    expect((file.body as Buffer).toString()).toBe('PK standard');
    const sent = fake.calls.find((item) => item.path === `${TOOL}/export-scheme`)?.body as Record<string, unknown>;
    expect(sent).toMatchObject({ title: 'Fractions', overview: 'Fractions first.', paperSize: 'A4' });
    expect(sent.details).toEqual(['9X Maths', 'Mathematics', 'Year 9', '2 weeks', 'From 4 Jan']);
    expect((sent.rows as Array<Record<string, string>>)[1]).toMatchObject({
      week: 'Week 2',
      dates: '11 Jan – 15 Jan',
      lessons: '1. Scaling fractions\n2. Simplifying fractions',
      standards: 'MA3.1 Use equivalent fractions',
    });
  });

  it('downloads a scheme into the teacher’s own SOL template, and refuses another’s or an unplanned scheme', async () => {
    const id = await plannedScheme();
    const sol = (await upload()).body.id as string;
    const file = await call('post', `/schemes/${id}/download`, teacher).send({ templateId: sol }).buffer(true).parse(binary);
    expect((file.body as Buffer).toString()).toBe('PK school sol');
    const sent = fake.calls.find((item) => item.path === `${TOOL}/render-sol-template`)?.body as Record<string, unknown>;
    expect(sent).toMatchObject({ tableIndex: 1, headerRow: 0, filename: 'Fractions' });
    expect((sent.file as { kind: string }).kind).toBe('docx');
    expect(sent.rows).toHaveLength(2);

    const other = (await signIn('other@sol.test')).cookie;
    const theirs = (await upload(other)).body.id as string;
    expect((await call('post', `/schemes/${id}/download`, teacher).send({ templateId: theirs })).status).toBe(404);
    expect((await call('post', `/schemes/${id}/download`, teacher).send({ templateId: 'nope' })).status).toBe(404);

    const draft = await call('post', '/schemes', teacher).send({ classId, title: 'Ratio', layout: 'term-overview', units: [{ title: 'Ratio', topics: [] }], weekCount: 2, lessonsPerWeek: 1 });
    expect((await call('post', `/schemes/${draft.body.id}/download`, teacher).send({})).status).toBe(400);
  });

  it('fills a template’s columns as the teacher chose, own text by heading (#1320)', async () => {
    const made = await call('post', '/schemes', teacher).send({
      classId,
      title: 'Architecture',
      layout: 'term-overview',
      units: [{ title: 'Architecture', topics: [] }],
      weekCount: 2,
      lessonsPerWeek: 1,
      // The template read "Notes" as nothing and "Unit" as the unit; the teacher made "Unit" their own text.
      columns: [
        { heading: 'Week', field: 'week' },
        { heading: 'unit', field: null, words: 20 },
        { heading: 'Notes', field: null },
      ],
    });
    await call('post', `/schemes/${made.body.id}/generate`, teacher).expect(200);
    const sol = (await upload()).body.id as string;
    await call('post', `/schemes/${made.body.id}/download`, teacher).send({ templateId: sol }).buffer(true).parse(binary).expect(200);
    const sent = fake.calls.find((item) => item.path === `${TOOL}/render-sol-template`)?.body as { columns: unknown[] };
    expect(sent.columns).toEqual([COLUMNS[0], { ...COLUMNS[1], field: null }, COLUMNS[2], COLUMNS[3]]);

    await call('post', `/schemes/${made.body.id}/download`, teacher).send({}).buffer(true).parse(binary).expect(200);
    const standard = fake.calls.find((item) => item.path === `${TOOL}/export-scheme`)?.body as { columns: Array<{ heading: string }> };
    expect(standard.columns.map((column) => column.heading)).toEqual(['Week', 'unit', 'Notes']);
  });

  it('works out each week’s dates from week 1’s Monday', () => {
    expect(weekDates('2026-12-07', 1)).toBe('7 Dec – 11 Dec');
    expect(weekDates('2026-12-28', 2)).toBe('4 Jan – 8 Jan');
    expect(weekDates('', 1)).toBe('');
    expect(schemeRows({ startDate: '', weeks: [{ ...week(3), planned: [], standards: [{ code: '', text: 'Own standard', aiSuggested: false }] }] })[0]).toMatchObject({
      week: 'Week 3',
      dates: '',
      standards: 'Own standard',
    });
  });
});
