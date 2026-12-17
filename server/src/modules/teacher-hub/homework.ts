/**
 * Class homework (#934, extended in #1049): a teacher sets a worksheet, a Skills Quest topic, a
 * past paper, a flashcard pack or their own custom task for one or more classrooms (all of each
 * class, or chosen students), with a title, instructions, a task type and a due date and time.
 * They see how many have finished; the students see it on their profile.
 *
 * Teacher (`/api/teacher`, the Teacher Hub's own router and role):
 *   GET  /classrooms/:classroomId/homework   newest first, with progress, and each student's tally;
 *                                            worksheets set through the old assign route too
 *   POST /homework                           { classroomIds, type, resourceId?, title?, instructions?,
 *                                              taskType?, attachmentUrl?, studentIds?, dueAt? }
 *   POST /homework/attachment                a custom task's file (see index.ts)
 *   GET  /flashcard-decks                    packs a teacher can set
 *
 * Student (`/api/homework`, the `homework` flag):
 *   GET  /mine                               what is set for me, with where to do it and done or not
 *   POST /:id/done  { done }                 tick it off (or not)
 *
 * A Skills Quest topic also counts as done once the learner has made progress on it in Skill
 * Quest; everything else is done when the learner says so. Setting a worksheet also gives the
 * students access to it (its own assignment rows), as the old assign route did.
 */

import mongoose, { isValidObjectId, Schema, type Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../core/errors/index.js';
import FlashcardDeck from '../../legacy/models/FlashcardDeck.js';
import Flashcard from '../../legacy/models/Flashcard.js';
import PastPaper from '../../legacy/models/PastPaper.js';
import SchoolSubject from '../../legacy/models/SchoolSubject.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import Topic from '../../legacy/models/Topic.js';
import Unit from '../../legacy/models/Unit.js';
import { Classroom, ClassroomMember } from '../classrooms/model.js';
import { GeneratedDeck } from '../flashcards/model.js';
import { Worksheet } from '../worksheets/model.js';

export const HOMEWORK_TYPES = ['worksheet', 'past-paper', 'skills-quest', 'flashcards', 'custom'] as const;
export type StoredHomeworkType = (typeof HOMEWORK_TYPES)[number];

export const TASK_TYPES = ['learn', 'practice', 'quiz', 'revision'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/** Where a custom task's file is stored (`index.ts` uploads it). */
export const ATTACHMENT_FOLDER = 'homework';

type HomeworkAttrs = {
  classroomId: Types.ObjectId;
  teacherId: Types.ObjectId;
  type: StoredHomeworkType;
  resourceId: string;
  title: string;
  tags: string[];
  /** Where a student does it: the worksheet, the paper's PDF, the topic, the pack, the file. */
  href: string;
  instructions: string;
  taskType: TaskType;
  studentIds: Types.ObjectId[];
  assignedKind: 'class' | 'students';
  dueAt: Date | null;
  completions: { studentId: Types.ObjectId; at: Date }[];
  createdAt: Date;
};

export type Row = HomeworkAttrs & { _id: Types.ObjectId };

const HomeworkSchema = new Schema<HomeworkAttrs>(
  {
    classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: HOMEWORK_TYPES, required: true },
    resourceId: { type: String, default: '' },
    title: { type: String, required: true, maxlength: 200 },
    tags: { type: [String], default: [] },
    href: { type: String, default: '' },
    instructions: { type: String, default: '', maxlength: 2000 },
    taskType: { type: String, enum: TASK_TYPES, default: 'practice' },
    studentIds: { type: [Schema.Types.ObjectId], default: [] },
    assignedKind: { type: String, enum: ['class', 'students'], default: 'class' },
    dueAt: { type: Date, default: null },
    completions: {
      type: [new Schema({ studentId: { type: Schema.Types.ObjectId, required: true }, at: { type: Date, required: true } }, { _id: false })],
      default: [],
    },
  },
  { timestamps: true, collection: 'class_homework' },
);
HomeworkSchema.index({ studentIds: 1, createdAt: -1 });

export const ClassHomework: mongoose.Model<HomeworkAttrs> =
  (mongoose.models.ClassHomework as mongoose.Model<HomeworkAttrs>) ||
  mongoose.model<HomeworkAttrs>('ClassHomework', HomeworkSchema);

const objectId = z.string().refine(isValidObjectId, 'not an id');

export const createHomeworkSchema = z
  .object({
    /** One or more of the teacher's classes; `classroomId` is the single-class form (#934). */
    classroomIds: z.array(objectId).min(1).max(20).optional(),
    classroomId: objectId.optional(),
    type: z.enum(HOMEWORK_TYPES),
    resourceId: z.string().trim().max(64).optional(),
    title: z.string().trim().max(160).optional(),
    instructions: z.string().trim().max(2000).optional(),
    taskType: z.enum(TASK_TYPES).optional(),
    attachmentUrl: z
      .string()
      .trim()
      .regex(new RegExp(`^/api/uploads/${ATTACHMENT_FOLDER}/[\\w.-]+$`), 'must be a homework upload')
      .optional(),
    /** Chosen students; left out, every student in each chosen class. */
    studentIds: z.array(objectId).max(500).optional(),
    dueAt: z.string().datetime().optional(),
  })
  .refine((b) => Boolean(b.classroomIds?.length || b.classroomId), { message: 'choose a class', path: ['classroomIds'] })
  .refine((b) => b.type === 'custom' || Boolean(b.resourceId), { message: 'choose something to set', path: ['resourceId'] })
  .refine((b) => b.type !== 'custom' || Boolean(b.title), { message: 'give the homework a title', path: ['title'] });

export const doneSchema = z.object({ done: z.boolean().default(true) });

/** The wire shape the Teacher Hub's Homework tab reads (#935). */
export type HomeworkItemDto = {
  id: string;
  type: StoredHomeworkType;
  resourceId: string;
  title: string;
  tags: string[];
  instructions: string;
  taskType: TaskType;
  assignedTo: { kind: 'class' | 'students'; count: number };
  assignedAt: string;
  dueAt: string | null;
  progress: { completed: number; total: number } | null;
};

/** One student's homework in a class, for the table: set, and finished. */
export type StudentTallyDto = { id: string; assigned: number; done: number };

type Resolved = { title: string; tags: string[]; href: string };

function capitalise(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function unknown(what: string): AppError {
  return AppError.badRequest('HOMEWORK_UNKNOWN_RESOURCE', `That ${what} could not be found`);
}

/** What is being set, named the way a teacher and a student read it. */
async function resolveResource(
  teacherId: string,
  type: StoredHomeworkType,
  resourceId: string,
  attachmentUrl: string | undefined,
): Promise<Resolved> {
  if (type === 'custom') return { title: '', tags: [], href: attachmentUrl ?? '' };
  if (!isValidObjectId(resourceId)) throw unknown('item');

  if (type === 'worksheet') {
    const sheet = (await Worksheet.findOne({ _id: resourceId, ownerId: teacherId, status: 'ready' })
      .select('title subtitle')
      .lean()) as { title?: string; subtitle?: string } | null;
    if (!sheet) throw unknown('worksheet');
    const subject = (sheet.subtitle || '').split('·')[0]?.trim();
    return { title: sheet.title || 'Worksheet', tags: subject ? [subject] : [], href: `/worksheets/${resourceId}` };
  }

  if (type === 'flashcards') {
    const made = (await GeneratedDeck.findById(resourceId).select('title subject unit').lean()) as {
      title?: string;
      subject?: string;
      unit?: string;
    } | null;
    const deck =
      made ??
      ((await FlashcardDeck.findOne({ _id: resourceId, isPublic: true }).select('title subject unit').lean()) as {
        title?: string;
        subject?: string;
        unit?: string;
      } | null);
    if (!deck) throw unknown('flashcard pack');
    return {
      title: deck.title || 'Flashcards',
      tags: [capitalise(deck.subject || ''), deck.unit || ''].filter(Boolean),
      href: `/flashcards/${resourceId}`,
    };
  }

  if (type === 'past-paper') {
    const paper = (await PastPaper.findOne({ _id: resourceId, isPublic: { $ne: false } }).lean()) as {
      title?: string;
      subject?: string;
      paperNumber?: string;
      board?: string;
      series?: string;
      examYear?: number;
      tier?: string;
      examPaperUrl?: string;
      url?: string;
    } | null;
    if (!paper) throw unknown('past paper');
    const subject = capitalise(String(paper.subject || 'Past paper'));
    const series = [paper.series, paper.examYear].filter(Boolean).join(' ');
    return {
      title: paper.title?.trim() || `${subject}${paper.paperNumber ? ` (${paper.paperNumber})` : ''}`,
      tags: [subject, paper.board && paper.board !== 'General' ? paper.board : '', series, paper.tier || ''].filter(Boolean),
      href: paper.examPaperUrl || paper.url || '/past-papers',
    };
  }

  const topic = (await Topic.findById(resourceId).select('name subjectId unitId').lean()) as {
    name?: string;
    subjectId?: Types.ObjectId;
    unitId?: Types.ObjectId;
  } | null;
  if (!topic) throw unknown('Skills Quest topic');
  const [subject, unit] = await Promise.all([
    topic.subjectId ? (SchoolSubject.findById(topic.subjectId).select('name').lean() as Promise<{ name?: string } | null>) : null,
    topic.unitId ? (Unit.findById(topic.unitId).select('name').lean() as Promise<{ name?: string } | null>) : null,
  ]);
  return {
    title: topic.name || 'Skills Quest topic',
    tags: [subject?.name || '', unit?.name || ''].filter(Boolean),
    href: `/skill-quest/topic/${resourceId}`,
  };
}

/** The classroom, if this teacher owns it, and the ids of its students. */
export async function ownedClassroom(teacherId: string, classroomId: string): Promise<string[]> {
  if (!isValidObjectId(classroomId)) throw AppError.notFound('Classroom not found');
  const classroom = await Classroom.findOne({ _id: classroomId, teacherId }).select('_id').lean();
  if (!classroom) throw AppError.notFound('Classroom not found');
  const members = (await ClassroomMember.find({ classroomId }).select('studentId').lean()) as { studentId: Types.ObjectId }[];
  return members.map((m) => String(m.studentId));
}

/** Students who have finished each piece: ticked off, or (a quest) progressed in Skill Quest. */
export async function finishedBy(rows: Row[]): Promise<Map<string, Set<string>>> {
  const done = new Map<string, Set<string>>();
  const quests = rows.filter((row) => row.type === 'skills-quest');
  const progress = quests.length
    ? ((await SkillProgress.find({
        skillId: { $in: [...new Set(quests.map((q) => q.resourceId))].filter(isValidObjectId) },
        userId: { $in: [...new Set(quests.flatMap((q) => q.studentIds.map(String)))] },
        $or: [{ status: { $ne: 'not_started' } }, { points: { $gt: 0 } }],
      })
        .select('userId skillId')
        .lean()) as { userId: Types.ObjectId; skillId: Types.ObjectId }[])
    : [];
  for (const row of rows) {
    const set = new Set(row.completions.map((c) => String(c.studentId)));
    if (row.type === 'skills-quest') {
      for (const p of progress) if (String(p.skillId) === row.resourceId) set.add(String(p.userId));
    }
    done.set(String(row._id), set);
  }
  return done;
}

export function toDto(row: Row, finished: Set<string>): HomeworkItemDto {
  const ids = row.studentIds.map(String);
  return {
    id: String(row._id),
    type: row.type,
    resourceId: row.resourceId,
    title: row.title,
    tags: row.tags,
    instructions: row.instructions ?? '',
    taskType: row.taskType ?? 'practice',
    assignedTo: { kind: row.assignedKind, count: ids.length },
    assignedAt: new Date(row.createdAt).toISOString(),
    dueAt: row.dueAt ? new Date(row.dueAt).toISOString() : null,
    progress: { completed: ids.filter((id) => finished.has(id)).length, total: ids.length },
  };
}

/** Give these students access to a worksheet, as `POST /api/worksheets/:id/assign` does. */
async function shareWorksheet(teacherId: string, worksheetId: string, studentIds: string[], dueAt: Date | null, message: string) {
  const sheet = await Worksheet.findOne({ _id: worksheetId, ownerId: teacherId });
  if (!sheet) return;
  const already = new Set(sheet.assignments.map((a) => a.studentId));
  for (const studentId of studentIds) {
    if (already.has(studentId)) continue;
    sheet.assignments.push({
      studentId,
      assignedBy: teacherId,
      assignedAt: new Date(),
      ...(dueAt ? { dueAt } : {}),
      ...(message ? { message } : {}),
    });
  }
  await sheet.save();
}

export async function createHomework(
  teacherId: string,
  body: z.infer<typeof createHomeworkSchema>,
): Promise<{ homework: HomeworkItemDto; items: HomeworkItemDto[]; assigned: number }> {
  const classroomIds = [...new Set(body.classroomIds?.length ? body.classroomIds : [body.classroomId!])];
  const rosters = await Promise.all(classroomIds.map((id) => ownedClassroom(teacherId, id)));
  const chosen = body.studentIds ? new Set(body.studentIds) : null;
  if (chosen) {
    const inAny = new Set(rosters.flat());
    const strangers = [...chosen].filter((id) => !inAny.has(id));
    if (strangers.length) {
      throw AppError.badRequest('HOMEWORK_NOT_IN_CLASS', 'Some students are not in these classes', { studentIds: strangers });
    }
  }

  const resolved = await resolveResource(teacherId, body.type, body.resourceId ?? '', body.attachmentUrl);
  const title = body.title || resolved.title;
  const dueAt = body.dueAt ? new Date(body.dueAt) : null;
  const instructions = body.instructions ?? '';

  const rows: Row[] = [];
  for (const [i, classroomId] of classroomIds.entries()) {
    const members = rosters[i]!;
    const studentIds = chosen ? members.filter((id) => chosen.has(id)) : members;
    if (studentIds.length === 0) continue;
    const created = await ClassHomework.create({
      classroomId,
      teacherId,
      type: body.type,
      resourceId: body.resourceId ?? '',
      title,
      tags: resolved.tags,
      href: resolved.href,
      instructions,
      taskType: body.taskType ?? 'practice',
      studentIds,
      assignedKind: studentIds.length === members.length ? 'class' : 'students',
      dueAt,
    });
    rows.push(created.toObject() as Row);
  }
  if (!rows.length) {
    throw AppError.badRequest('HOMEWORK_NO_STUDENTS', 'There are no students to set this for yet');
  }

  if (body.type === 'worksheet') {
    await shareWorksheet(teacherId, body.resourceId!, [...new Set(rows.flatMap((r) => r.studentIds.map(String)))], dueAt, instructions);
  }

  const finished = await finishedBy(rows);
  const items = rows.map((row) => toDto(row, finished.get(String(row._id)) ?? new Set()));
  return { homework: items[0]!, items, assigned: rows.reduce((sum, r) => sum + r.studentIds.length, 0) };
}

/**
 * A classroom's homework, newest first, and each student's tally: the stored kinds, and the
 * worksheets set to its students the old way (not tracked, so they count as set, not done).
 */
export async function classHomework(
  teacherId: string,
  classroomId: string,
): Promise<{ homework: HomeworkItemDto[]; students: StudentTallyDto[] }> {
  const members = await ownedClassroom(teacherId, classroomId);
  const rows = (await ClassHomework.find({ classroomId, teacherId }).sort({ createdAt: -1 }).lean()) as Row[];
  const finished = await finishedBy(rows);
  const stored = rows.map((row) => toDto(row, finished.get(String(row._id)) ?? new Set()));

  const roster = new Set(members);
  const tally = new Map(members.map((id) => [id, { id, assigned: 0, done: 0 }]));
  for (const row of rows) {
    const done = finished.get(String(row._id)) ?? new Set();
    for (const id of row.studentIds.map(String)) {
      const t = tally.get(id);
      if (!t) continue;
      t.assigned += 1;
      if (done.has(id)) t.done += 1;
    }
  }

  const storedSheets = new Set(rows.filter((r) => r.type === 'worksheet').map((r) => r.resourceId));
  const sheets = members.length
    ? ((await Worksheet.find({ ownerId: teacherId, 'assignments.studentId': { $in: members } })
        .select('title subtitle assignments')
        .lean()) as unknown as {
        _id: Types.ObjectId;
        title?: string;
        subtitle?: string;
        assignments: { studentId: string; assignedAt: Date; dueAt?: Date }[];
      }[])
    : [];
  const worksheets: HomeworkItemDto[] = sheets
    .filter((sheet) => !storedSheets.has(String(sheet._id)))
    .map((sheet) => {
      const mine = sheet.assignments.filter((a) => roster.has(a.studentId));
      for (const a of mine) {
        const t = tally.get(a.studentId);
        if (t) t.assigned += 1;
      }
      const latest = mine.reduce((at, a) => (new Date(a.assignedAt) > at ? new Date(a.assignedAt) : at), new Date(0));
      const due = mine.find((a) => a.dueAt)?.dueAt;
      const subject = (sheet.subtitle || '').split('·')[0]?.trim();
      return {
        id: `worksheet-${String(sheet._id)}`,
        type: 'worksheet' as const,
        resourceId: String(sheet._id),
        title: sheet.title || 'Worksheet',
        tags: subject ? [subject] : [],
        instructions: '',
        taskType: 'practice' as const,
        assignedTo: { kind: mine.length === members.length ? ('class' as const) : ('students' as const), count: mine.length },
        assignedAt: latest.toISOString(),
        dueAt: due ? new Date(due).toISOString() : null,
        // Set the old way: not marked done anywhere.
        progress: null,
      };
    });

  return {
    homework: [...stored, ...worksheets].sort((a, b) => b.assignedAt.localeCompare(a.assignedAt)),
    students: [...tally.values()],
  };
}

/** The student's side: what is set for me, where to do it, and whether I have finished it. */
export async function myHomework(studentId: string) {
  const rows = (await ClassHomework.find({ studentIds: studentId }).sort({ createdAt: -1 }).limit(50).lean()) as Row[];
  const finished = await finishedBy(rows);
  return rows.map((row) => ({
    id: String(row._id),
    type: row.type,
    resourceId: row.resourceId,
    title: row.title,
    tags: row.tags,
    href: row.href,
    instructions: row.instructions ?? '',
    taskType: row.taskType ?? 'practice',
    assignedAt: new Date(row.createdAt).toISOString(),
    dueAt: row.dueAt ? new Date(row.dueAt).toISOString() : null,
    done: finished.get(String(row._id))?.has(studentId) ?? false,
  }));
}

export async function markDone(studentId: string, homeworkId: string, done: boolean) {
  if (!isValidObjectId(homeworkId)) throw AppError.notFound('Homework not found');
  const row = await ClassHomework.findOne({ _id: homeworkId, studentIds: studentId });
  if (!row) throw AppError.notFound('Homework not found');
  row.completions = row.completions.filter((c) => String(c.studentId) !== studentId) as typeof row.completions;
  if (done) row.completions.push({ studentId: new mongoose.Types.ObjectId(studentId), at: new Date() });
  await row.save();
  return { id: homeworkId, done };
}

/** Packs a teacher can set: the published ones, and the pool decks written for curriculum topics. */
export async function flashcardPacks() {
  const [published, generated] = await Promise.all([
    FlashcardDeck.find({ isPublic: true }).select('title subject unit').sort({ subject: 1, title: 1 }).limit(200).lean() as Promise<
      { _id: Types.ObjectId; title?: string; subject?: string; unit?: string }[]
    >,
    GeneratedDeck.aggregate<{ _id: Types.ObjectId; title: string; subject: string; unit: string; keyStage: string; yearGroup: string; cards: number }>([
      { $sort: { updatedAt: -1 } },
      { $limit: 300 },
      { $project: { title: 1, subject: 1, unit: 1, keyStage: 1, yearGroup: 1, cards: { $size: { $ifNull: ['$cards', []] } } } },
    ]),
  ]);
  const counts = published.length
    ? await Flashcard.aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { deckId: { $in: published.map((d) => d._id) } } },
        { $group: { _id: '$deckId', n: { $sum: 1 } } },
      ])
    : [];
  const byDeck = new Map(counts.map((c) => [String(c._id), c.n]));
  return [
    ...published.map((d) => ({
      id: String(d._id),
      title: d.title || 'Flashcards',
      subject: capitalise(d.subject || ''),
      unit: d.unit || '',
      keyStage: '',
      yearGroup: '',
      cards: byDeck.get(String(d._id)) ?? 0,
    })),
    ...generated.map((d) => ({
      id: String(d._id),
      title: d.title || 'Flashcards',
      subject: d.subject || '',
      unit: d.unit || '',
      keyStage: d.keyStage || '',
      yearGroup: d.yearGroup || '',
      cards: d.cards,
    })),
  ].filter((d) => d.cards > 0);
}
