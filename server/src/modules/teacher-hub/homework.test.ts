/**
 * #934: a teacher sets a past paper or a Skills Quest topic for a classroom; the class list shows
 * how many finished; students see what is set for them and mark a past paper done.
 */

import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import PastPaper from '../../legacy/models/PastPaper.js';
import SchoolSubject from '../../legacy/models/SchoolSubject.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import Topic from '../../legacy/models/Topic.js';
import Unit from '../../legacy/models/Unit.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { classroomsModule } from '../classrooms/index.js';
import { Classroom, ClassroomMember } from '../classrooms/model.js';
import { Worksheet } from '../worksheets/model.js';
import FlashcardDeck from '../../legacy/models/FlashcardDeck.js';
import Flashcard from '../../legacy/models/Flashcard.js';
import { ClassHomework } from './homework.js';
import Quiz from '../../legacy/models/Quiz.js';
import QuizAttempt from '../../legacy/models/QuizAttempt.js';
import { StudyTimeDay } from '../parent-hub/studyTime.js';
import { londonYmd } from '../parent-hub/week.js';
import { teacherHubModule } from './index.js';

let app: ReturnType<typeof createApp>;

function cookieOf(res: request.Response): string {
  const raw = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  return raw.map((line) => line.split(';')[0]).filter((pair) => !pair.endsWith('=')).join('; ');
}

beforeAll(() => {
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
  });
  app = createApp({ config, modules: [authModule, classroomsModule, teacherHubModule], engine: null, cache: createMemoryCache() });
});

beforeEach(async () => {
  await Promise.all(
    [User, Classroom, ClassroomMember, ClassHomework, PastPaper, Topic, Unit, SchoolSubject, SkillProgress, Worksheet, FlashcardDeck, Flashcard].map((m) =>
      (m as mongoose.Model<unknown>).deleteMany({}),
    ),
  );
});

afterAll(async () => {
  await User.deleteMany({});
});

async function signIn(role: 'teacher' | 'student', email: string) {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'correct horse battery', name: email.split('@')[0], role });
  expect([200, 201]).toContain(res.status);
  return { cookie: cookieOf(res), id: String((await User.findOne({ email }).lean())!._id) };
}

async function classWithTwo() {
  const teacher = await signIn('teacher', 'teach@school.test');
  const amy = await signIn('student', 'amy@student.test');
  const ben = await signIn('student', 'ben@student.test');
  const made = await request(app).post('/api/classrooms').set('Cookie', teacher.cookie).send({ name: '10B Biology' });
  for (const s of [amy, ben]) {
    await request(app).post('/api/classrooms/join').set('Cookie', s.cookie).send({ code: made.body.code });
  }
  return { teacher, amy, ben, classroomId: made.body.id as string };
}

async function questTopic() {
  const gradeId = new mongoose.Types.ObjectId();
  const subject = await SchoolSubject.create({ key: 'biology', name: 'Biology', gradeId });
  const unit = await Unit.create({ key: 'cells', name: 'Cells', gradeId, subjectId: subject._id });
  return Topic.create({ key: 'cell-structure', name: 'Cell Structure', gradeId, subjectId: subject._id, unitId: unit._id });
}

describe('class homework', () => {
  it('sets a Skills Quest topic and counts students who have done it in Skill Quest', async () => {
    const { teacher, amy, ben, classroomId } = await classWithTwo();
    const topic = await questTopic();

    const set = await request(app)
      .post('/api/teacher/homework')
      .set('Cookie', teacher.cookie)
      .send({ classroomId, type: 'skills-quest', resourceId: String(topic._id), studentIds: [amy.id, ben.id], dueAt: '2030-01-10T23:59:00.000Z' });
    expect(set.status).toBe(201);
    expect(set.body.assigned).toBe(2);
    expect(set.body.homework).toMatchObject({
      type: 'skills-quest',
      title: 'Cell Structure',
      tags: ['Biology', 'Cells'],
      assignedTo: { kind: 'class', count: 2 },
      dueAt: '2030-01-10T23:59:00.000Z',
      progress: { completed: 0, total: 2 },
    });

    await SkillProgress.create({ userId: amy.id, skillId: topic._id, status: 'learning', points: 10 });
    const list = await request(app).get(`/api/teacher/classrooms/${classroomId}/homework`).set('Cookie', teacher.cookie);
    expect(list.status).toBe(200);
    expect(list.body.homework[0].progress).toEqual({ completed: 1, total: 2 });

    const mine = await request(app).get('/api/homework/mine').set('Cookie', amy.cookie);
    expect(mine.body.homework[0]).toMatchObject({ title: 'Cell Structure', href: `/skill-quest/topic/${String(topic._id)}`, done: true });
  });

  it('sets a past paper for some students, who mark it done', async () => {
    const { teacher, amy, ben, classroomId } = await classWithTwo();
    const paper = await PastPaper.create({
      subject: 'maths',
      examYear: 2023,
      series: 'June',
      board: 'AQA',
      paperNumber: 'Paper 1',
      examPaperUrl: 'https://example.com/p1.pdf',
    });

    const set = await request(app)
      .post('/api/teacher/homework')
      .set('Cookie', teacher.cookie)
      .send({ classroomId, type: 'past-paper', resourceId: String(paper._id), studentIds: [amy.id] });
    expect(set.status).toBe(201);
    expect(set.body.homework).toMatchObject({
      title: 'Maths (Paper 1)',
      tags: ['Maths', 'AQA', 'June 2023'],
      assignedTo: { kind: 'students', count: 1 },
    });

    expect((await request(app).get('/api/homework/mine').set('Cookie', ben.cookie)).body.homework).toEqual([]);
    const mine = await request(app).get('/api/homework/mine').set('Cookie', amy.cookie);
    expect(mine.body.homework[0]).toMatchObject({ href: 'https://example.com/p1.pdf', done: false });

    const done = await request(app).post(`/api/homework/${mine.body.homework[0].id}/done`).set('Cookie', amy.cookie).send({ done: true });
    expect(done.status).toBe(200);
    const list = await request(app).get(`/api/teacher/classrooms/${classroomId}/homework`).set('Cookie', teacher.cookie);
    expect(list.body.homework[0].progress).toEqual({ completed: 1, total: 1 });

    // Someone it was not set for cannot touch it.
    const other = await request(app).post(`/api/homework/${mine.body.homework[0].id}/done`).set('Cookie', ben.cookie).send({ done: true });
    expect(other.status).toBe(404);
  });

  it('lists worksheets set the old way, and keeps other teachers and outsiders out', async () => {
    const { teacher, amy, classroomId } = await classWithTwo();
    await Worksheet.create({
      ownerId: teacher.id,
      ownerRole: 'teacher',
      status: 'ready',
      input: {},
      keyStage: 'KS4',
      yearGroup: 'Year 10',
      subjectId: 1,
      topicId: 1,
      title: 'Osmosis practice',
      subtitle: 'Biology · Year 10',
      assignments: [{ studentId: amy.id, assignedBy: teacher.id, assignedAt: new Date() }],
    } as never);
    const list = await request(app).get(`/api/teacher/classrooms/${classroomId}/homework`).set('Cookie', teacher.cookie);
    expect(list.body.homework).toEqual([
      expect.objectContaining({ type: 'worksheet', title: 'Osmosis practice', tags: ['Biology'], progress: null, assignedTo: { kind: 'students', count: 1 } }),
    ]);

    const stranger = await signIn('teacher', 'other@school.test');
    expect((await request(app).get(`/api/teacher/classrooms/${classroomId}/homework`).set('Cookie', stranger.cookie)).status).toBe(404);
    const outsider = await signIn('student', 'out@student.test');
    const topic = await questTopic();
    const refused = await request(app)
      .post('/api/teacher/homework')
      .set('Cookie', teacher.cookie)
      .send({ classroomId, type: 'skills-quest', resourceId: String(topic._id), studentIds: [outsider.id] });
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe('HOMEWORK_NOT_IN_CLASS');
  });
});

describe('following up homework (#1192)', () => {
  it('shows who a task was set for, who did it, their quiz result and study time', async () => {
    const { teacher, amy, ben, classroomId } = await classWithTwo();
    const topic = await questTopic();
    const set = await request(app)
      .post('/api/teacher/homework')
      .set('Cookie', teacher.cookie)
      .send({ classroomId, type: 'skills-quest', resourceId: String(topic._id), studentIds: [amy.id, ben.id] });
    const id = set.body.homework.id as string;

    await SkillProgress.create({ userId: amy.id, skillId: topic._id, status: 'stronger', points: 40 });
    const quiz = await Quiz.create({ title: 'Cells quiz', subject: 'science', unit: 'cells', topicId: topic._id, questions: [] });
    await QuizAttempt.create({ userId: amy.id, quizId: quiz._id, correctCount: 7, totalQuestions: 10, scorePct: 70 });
    await StudyTimeDay.create({ userId: amy.id, date: londonYmd(new Date()), minutes: 25 });

    const detail = await request(app).get(`/api/teacher/homework/${id}`).set('Cookie', teacher.cookie);
    expect(detail.status).toBe(200);
    expect(detail.body.homework).toMatchObject({ id, title: 'Cell Structure', classroomName: '10B Biology', progress: { completed: 1, total: 2 } });
    expect(detail.body.students).toEqual([
      expect.objectContaining({ id: amy.id, name: 'amy', done: true, result: 'Quiz 7/10 (70%) · Stronger · 40 points', scorePct: 70, minutesThisWeek: 25 }),
      expect.objectContaining({ id: ben.id, name: 'ben', done: false, result: null, minutesThisWeek: 0 }),
    ]);

    const student = await request(app).get(`/api/teacher/classrooms/${classroomId}/students/${amy.id}`).set('Cookie', teacher.cookie);
    expect(student.status).toBe(200);
    expect(student.body.student).toMatchObject({ name: 'amy', minutesThisWeek: 25 });
    expect(student.body.homework[0]).toMatchObject({ id, title: 'Cell Structure', done: true, result: 'Quiz 7/10 (70%) · Stronger · 40 points' });

    // The class page's study time is the real study time now, not 0.
    const overview = await request(app).get('/api/teacher/overview').set('Cookie', teacher.cookie);
    expect(overview.body.students.find((s: { id: string }) => s.id === amy.id).minutesThisWeek).toBe(25);

    // Another teacher sees neither.
    const other = await signIn('teacher', 'other@school.test');
    expect((await request(app).get(`/api/teacher/homework/${id}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).get(`/api/teacher/classrooms/${classroomId}/students/${amy.id}`).set('Cookie', other.cookie)).status).toBe(404);
  });
});

describe('the full Assign Homework flow (#1049)', () => {
  it('creates a class with a subject and a year group', async () => {
    const teacher = await signIn('teacher', 'new@school.test');
    const made = await request(app)
      .post('/api/classrooms')
      .set('Cookie', teacher.cookie)
      .send({ name: 'Y8 Maths', subject: 'Maths', yearGroup: 'KS3' });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ name: 'Y8 Maths', subject: 'Maths', yearGroup: 'KS3' });
    const list = await request(app).get('/api/classrooms').set('Cookie', teacher.cookie);
    expect(list.body.classrooms[0]).toMatchObject({ subject: 'Maths', yearGroup: 'KS3' });
    const bad = await request(app).post('/api/classrooms').set('Cookie', teacher.cookie).send({ name: 'X', yearGroup: 'Year 99' });
    expect(bad.status).toBe(400);
  });

  it('sets a worksheet with details for the class, and gives the students access to it', async () => {
    const { teacher, amy, ben, classroomId } = await classWithTwo();
    const sheet = await Worksheet.create({
      ownerId: teacher.id,
      ownerRole: 'teacher',
      status: 'ready',
      input: {},
      keyStage: 'KS4',
      yearGroup: 'Year 10',
      subjectId: 1,
      topicId: 1,
      title: 'Fractions sheet',
      subtitle: 'Maths · Year 10',
      assignments: [],
    } as never);
    const set = await request(app)
      .post('/api/teacher/homework')
      .set('Cookie', teacher.cookie)
      .send({
        classroomIds: [classroomId],
        type: 'worksheet',
        resourceId: String(sheet._id),
        title: 'Fractions – Homework',
        instructions: 'Do questions 1 to 10.',
        taskType: 'practice',
        dueAt: '2030-02-01T16:00:00.000Z',
      });
    expect(set.status).toBe(201);
    expect(set.body.homework).toMatchObject({ title: 'Fractions – Homework', instructions: 'Do questions 1 to 10.', taskType: 'practice', tags: ['Maths'] });
    const stored = await Worksheet.findById(sheet._id).lean();
    expect(stored!.assignments.map((a) => a.studentId).sort()).toEqual([amy.id, ben.id].sort());

    // Listed once, not again as an old-style worksheet; each student's tally is there.
    const list = await request(app).get(`/api/teacher/classrooms/${classroomId}/homework`).set('Cookie', teacher.cookie);
    expect(list.body.homework).toHaveLength(1);
    expect(list.body.students).toEqual(expect.arrayContaining([{ id: amy.id, assigned: 1, done: 0 }]));

    const mine = await request(app).get('/api/homework/mine').set('Cookie', amy.cookie);
    expect(mine.body.homework[0]).toMatchObject({ type: 'worksheet', href: `/worksheets/${String(sheet._id)}`, instructions: 'Do questions 1 to 10.' });
    await request(app).post(`/api/homework/${mine.body.homework[0].id}/done`).set('Cookie', amy.cookie).send({ done: true });
    const after = await request(app).get(`/api/teacher/classrooms/${classroomId}/homework`).set('Cookie', teacher.cookie);
    expect(after.body.students).toEqual(expect.arrayContaining([{ id: amy.id, assigned: 1, done: 1 }]));
  });

  it('sets a flashcard pack, and a custom task with a file, across two classes', async () => {
    const { teacher, amy, classroomId } = await classWithTwo();
    const second = await request(app).post('/api/classrooms').set('Cookie', teacher.cookie).send({ name: 'Y9' });
    // A teacher on the individual plan gets one class; give this one a second directly.
    const otherId = second.status === 201 ? second.body.id : String((await Classroom.create({ teacherId: teacher.id, name: 'Y9', code: 'TEST-Y9AB', maxStudents: 30 }))._id);
    const cal = await signIn('student', 'cal@student.test');
    await ClassroomMember.create({ classroomId: otherId, studentId: cal.id });

    const deck = await FlashcardDeck.create({ title: 'Cell biology', subject: 'science', unit: 'Cells', isPublic: true });
    await Flashcard.create({ deckId: deck._id, question: 'Q', answer: 'A' } as never);
    const packs = await request(app).get('/api/teacher/flashcard-decks').set('Cookie', teacher.cookie);
    expect(packs.body.decks).toEqual([expect.objectContaining({ id: String(deck._id), title: 'Cell biology', subject: 'Science', cards: 1 })]);

    const cards = await request(app)
      .post('/api/teacher/homework')
      .set('Cookie', teacher.cookie)
      .send({ classroomIds: [classroomId, otherId], type: 'flashcards', resourceId: String(deck._id), taskType: 'revision' });
    expect(cards.status).toBe(201);
    expect(cards.body.items).toHaveLength(2);
    expect(cards.body.assigned).toBe(3);

    const file = await request(app)
      .post('/api/teacher/homework/attachment')
      .set('Cookie', teacher.cookie)
      .attach('file', Buffer.from('%PDF-1.4'), { filename: 'notes.pdf', contentType: 'application/pdf' });
    expect(file.status).toBe(201);
    expect(file.body.url).toMatch(/^\/api\/uploads\/homework\//);

    const custom = await request(app)
      .post('/api/teacher/homework')
      .set('Cookie', teacher.cookie)
      .send({ classroomIds: [classroomId], type: 'custom', title: 'Read chapter 3', instructions: 'Make notes.', attachmentUrl: file.body.url, studentIds: [amy.id] });
    expect(custom.status).toBe(201);
    expect(custom.body.homework).toMatchObject({ type: 'custom', title: 'Read chapter 3', assignedTo: { kind: 'students', count: 1 } });

    const mine = await request(app).get('/api/homework/mine').set('Cookie', amy.cookie);
    expect(mine.body.homework.map((h: { type: string }) => h.type)).toEqual(['custom', 'flashcards']);
    expect(mine.body.homework[0].href).toBe(file.body.url);
    expect(mine.body.homework[1].href).toBe(`/flashcards/${String(deck._id)}`);

    const untitled = await request(app).post('/api/teacher/homework').set('Cookie', teacher.cookie).send({ classroomIds: [classroomId], type: 'custom' });
    expect(untitled.status).toBe(400);
  });
});
