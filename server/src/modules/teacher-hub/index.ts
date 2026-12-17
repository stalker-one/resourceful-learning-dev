/**
 * `/api/teacher` — Teacher Hub student links (docs/tools/teacher-hub.md, #430).
 *
 * Teachers link existing student accounts by email so they can monitor progress and
 * assign worksheets. Full class / school models stay on #30.
 */

import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { authOf, requireAuth, requireRole } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import User from '../../legacy/models/User.js';
import type { ServerModule } from '../types.js';
import { buildTeacherOverview } from './overview.js';
import { homeworkDetail, studentHomework } from './detail.js';
import { learnerStatsFor } from '../parent-hub/progress.js';
import {
  TeacherClass,
  TeacherStudent,
  ensureClassCode,
  mintClassCode,
  type LinkedStudentDto,
  type TeacherStudentDoc,
} from './model.js';
import { progressForStudents } from './progress.js';
import multer from 'multer';
import { saveLocalUpload } from '../../legacy/utils/localUpload.js';
import {
  ATTACHMENT_FOLDER,
  classHomework,
  createHomework,
  createHomeworkSchema,
  doneSchema,
  flashcardPacks,
  markDone,
  myHomework,
} from './homework.js';

/** A custom task's file (#1049): documents and pictures a student can open, up to 10 MB. */
const ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, done) {
    if (ATTACHMENT_TYPES.has(file.mimetype)) done(null, true);
    else done(AppError.badRequest('HOMEWORK_FILE_TYPE', 'Attach a PDF, Word, PowerPoint or picture file'));
  },
});

export const FEATURE = 'teacher-hub';

const linkByEmailSchema = z.object({
  email: z.string().trim().email('Enter a valid student email.').max(200),
});

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

function toDto(
  link: TeacherStudentDoc,
  // Unset optional fields read back from Mongoose as null, not undefined; the fallbacks
  // below already handle that.
  user: { name?: string | null; email?: string | null },
): LinkedStudentDto {
  return {
    id: link.studentId.toString(),
    name: user.name || 'Student',
    email: user.email || '',
    linkedAt: (link as { createdAt?: Date }).createdAt
      ? new Date((link as { createdAt: Date }).createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export const teacherHubModule: ServerModule = {
  key: 'teacher-hub',
  feature: FEATURE,
  mount(app, ctx) {
    void ctx;
    const router = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });
    const teacherOnly: RequestHandler = requireRole('teacher');

    router.use(authed, teacherOnly, requireFeature(FEATURE));

    router.get(
      '/overview',
      handle(async (_req, res) => {
        const { userId: teacherId } = authOf(res);
        res.json(await buildTeacherOverview(teacherId));
      }),
    );

    router.get(
      '/students',
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const links = await TeacherStudent.find({ teacherId }).sort({ createdAt: 1 }).lean();
        const studentIds = links.map((link) => link.studentId);
        const users = studentIds.length
          ? await User.find({ _id: { $in: studentIds }, role: 'student' }).select('name email').lean()
          : [];
        const byId = new Map(users.map((user) => [String(user._id), user]));
        const students = links
          .map((link) => {
            const user = byId.get(String(link.studentId));
            return user ? toDto(link as TeacherStudentDoc, user) : null;
          })
          .filter((row): row is LinkedStudentDto => Boolean(row));
        res.json({ students });
      }),
    );

    router.post(
      '/students',
      validate({ body: linkByEmailSchema }),
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const email = (req.body as z.infer<typeof linkByEmailSchema>).email.trim().toLowerCase();

        const student = await User.findOne({ email, role: 'student' }).select('name email').lean();
        if (!student) {
          throw new AppError(
            'TEACHER_HUB_STUDENT_NOT_FOUND',
            404,
            'No student account found with that email. Ask them to sign up first, then try again.',
          );
        }

        const studentId = String(student._id);
        const existing = await TeacherStudent.findOne({ teacherId, studentId }).lean();
        if (existing) {
          res.status(200).json(toDto(existing as TeacherStudentDoc, student));
          return;
        }

        const link = await TeacherStudent.create({ teacherId, studentId });
        res.status(201).json(toDto(link as TeacherStudentDoc, student));
      }),
    );

    router.delete(
      '/students/:id',
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const studentId = String(req.params.id);
        if (!isValidObjectId(studentId)) {
          throw new AppError('TEACHER_HUB_STUDENT_NOT_FOUND', 404, 'Student not found.');
        }
        const deleted = await TeacherStudent.findOneAndDelete({ teacherId, studentId });
        if (!deleted) {
          throw new AppError('TEACHER_HUB_STUDENT_NOT_FOUND', 404, 'Student not found.');
        }
        res.status(204).send();
      }),
    );

    router.get(
      '/class',
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const code = await ensureClassCode(teacherId);
        const studentCount = await TeacherStudent.countDocuments({ teacherId });
        res.json({ code, studentCount });
      }),
    );

    router.post(
      '/class/rotate',
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        await ensureClassCode(teacherId);
        let code = mintClassCode();
        for (let attempt = 0; attempt < 8; attempt += 1) {
          try {
            await TeacherClass.updateOne({ teacherId }, { $set: { code } });
            const studentCount = await TeacherStudent.countDocuments({ teacherId });
            res.json({ code, studentCount });
            return;
          } catch (err) {
            const duplicate = err && typeof err === 'object' && 'code' in err && Number((err as { code: number }).code) === 11000;
            if (!duplicate) throw err;
            code = mintClassCode();
          }
        }
        throw new AppError('TEACHER_HUB_CODE_FAILED', 500, 'Could not allocate a class code.');
      }),
    );

    router.get(
      '/reports',
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const links = await TeacherStudent.find({ teacherId }).sort({ createdAt: 1 }).lean();
        const studentIds = links.map((link) => String(link.studentId));
        const users = studentIds.length
          ? await User.find({ _id: { $in: studentIds }, role: 'student' }).select('name email').lean()
          : [];
        const byId = new Map(users.map((user) => [String(user._id), user]));
        const [progress, stats] = await Promise.all([progressForStudents(studentIds), learnerStatsFor(studentIds)]);
        const students = studentIds
          .map((id) => {
            const user = byId.get(id);
            if (!user) return null;
            const row = progress.get(id);
            return {
              id,
              name: user.name || 'Student',
              email: user.email || '',
              topicsCompleted: row?.topicsCompleted ?? 0,
              activitiesWeek: row?.activitiesWeek ?? 0,
              // Real study time, as on the class page and the parent hub (#1192).
              minutesWeek: stats.get(id)?.weekMinutes ?? 0,
            };
          })
          .filter((row): row is NonNullable<typeof row> => Boolean(row));
        res.json({ students });
      }),
    );

    // —— class homework (#934) ——

    router.get(
      '/classrooms/:classroomId/homework',
      handle(async (req, res) => {
        res.json(await classHomework(authOf(res).userId, String(req.params.classroomId)));
      }),
    );

    // Who a task was set for, and how each of them got on (#1192).
    router.get(
      '/homework/:id',
      handle(async (req, res) => {
        res.json(await homeworkDetail(authOf(res).userId, String(req.params.id)));
      }),
    );

    // One student's homework in a class, with results and study time (#1192).
    router.get(
      '/classrooms/:classroomId/students/:studentId',
      handle(async (req, res) => {
        res.json(await studentHomework(authOf(res).userId, String(req.params.classroomId), String(req.params.studentId)));
      }),
    );

    router.post(
      '/homework/attachment',
      attachmentUpload.single('file') as unknown as RequestHandler,
      ((err: unknown, _req: Request, _res: Response, next: NextFunction) => {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          next(AppError.badRequest('HOMEWORK_FILE_TOO_LARGE', 'The file is too large (max 10 MB)'));
          return;
        }
        next(err);
      }) as unknown as RequestHandler,
      handle(async (req, res) => {
        const file = (req as unknown as { file?: Express.Multer.File }).file;
        if (!file) throw AppError.badRequest('HOMEWORK_NO_FILE', 'Choose a file to attach');
        const saved = saveLocalUpload(file, ATTACHMENT_FOLDER) as { url: string };
        res.status(201).json({ url: saved.url, name: file.originalname });
      }),
    );

    router.get(
      '/flashcard-decks',
      handle(async (_req, res) => {
        res.json({ decks: await flashcardPacks() });
      }),
    );

    router.post(
      '/homework',
      validate({ body: createHomeworkSchema }),
      handle(async (req, res) => {
        res.status(201).json(await createHomework(authOf(res).userId, req.body as z.infer<typeof createHomeworkSchema>));
      }),
    );

    app.use('/api/teacher', router);

    // The student's side of it: what is set for them, and marking a past paper done.
    const students = Router();
    students.use(authed, requireRole('student'), requireFeature('homework'));
    students.get(
      '/mine',
      handle(async (_req, res) => {
        res.json({ homework: await myHomework(authOf(res).userId) });
      }),
    );
    students.post(
      '/:id/done',
      validate({ body: doneSchema }),
      handle(async (req, res) => {
        const { done } = req.body as z.infer<typeof doneSchema>;
        res.json(await markDone(authOf(res).userId, String(req.params.id), done));
      }),
    );
    app.use('/api/homework', students);
  },
};
