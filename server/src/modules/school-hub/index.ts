/**
 * `/api/school` — School / Tuition Centre organisation dashboard (#540).
 *
 * Scoped to the signed-in `school_admin`. Teachers, classes and students are those the
 * admin has linked — never the whole platform.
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
import { progressForStudents, teacherClassModel, teacherStudentModel } from './links.js';
import {
  DEFAULT_TEACHER_LICENCES,
  SchoolOrg,
  SchoolTeacher,
  type TeacherAccountDto,
} from './model.js';

export const FEATURE = 'school-hub';

const patchOrgSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a school or tuition centre name.').max(120).optional(),
  })
  .strict();

const linkTeacherSchema = z.object({
  email: z.string().trim().email('Enter a valid teacher email.').max(200),
});

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

async function ensureOrg(adminId: string, fallbackName = 'My school') {
  const existing = await SchoolOrg.findOne({ adminId });
  if (existing) return existing;
  const admin = await User.findById(adminId).select('organisationName name').lean();
  const name = (admin?.organisationName || admin?.name || fallbackName).trim() || fallbackName;
  return SchoolOrg.create({
    adminId,
    name,
    teacherLicenceLimit: DEFAULT_TEACHER_LICENCES,
  });
}

async function teacherRows(adminId: string): Promise<TeacherAccountDto[]> {
  const links = await SchoolTeacher.find({ adminId }).sort({ createdAt: 1 }).lean();
  const teacherIds = links.map((link) => link.teacherId);
  const teachers = teacherIds.length
    ? await User.find({ _id: { $in: teacherIds }, role: 'teacher' }).select('name email').lean()
    : [];
  const byId = new Map(teachers.map((user) => [String(user._id), user]));
  const TeacherClass = teacherClassModel();
  const TeacherStudent = teacherStudentModel();
  const classes = teacherIds.length && TeacherClass
    ? await TeacherClass.find({ teacherId: { $in: teacherIds } }).select('teacherId code').lean()
    : [];
  const codeByTeacher = new Map(classes.map((row) => [String(row.teacherId), String((row as { code?: string }).code || '')]));
  const counts = teacherIds.length && TeacherStudent
    ? await TeacherStudent.aggregate<{ _id: unknown; count: number }>([
      { $match: { teacherId: { $in: teacherIds } } },
      { $group: { _id: '$teacherId', count: { $sum: 1 } } },
    ])
    : [];
  const countByTeacher = new Map(counts.map((row) => [String(row._id), row.count]));
  return links
    .map((link) => {
      const user = byId.get(String(link.teacherId));
      if (!user) return null;
      const id = String(link.teacherId);
      return {
        id,
        name: user.name || 'Teacher',
        email: user.email || '',
        linkedAt: (link as { createdAt?: Date }).createdAt
          ? new Date((link as { createdAt: Date }).createdAt).toISOString()
          : new Date().toISOString(),
        classCode: codeByTeacher.get(id) ?? null,
        studentCount: countByTeacher.get(id) ?? 0,
      };
    })
    .filter((row): row is TeacherAccountDto => Boolean(row));
}

export const schoolHubModule: ServerModule = {
  key: 'school-hub',
  feature: FEATURE,
  mount(app, ctx) {
    void ctx;
    const router = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });
    const schoolOnly: RequestHandler = requireRole('school_admin');

    router.use(authed, schoolOnly, requireFeature(FEATURE));

    router.get(
      '/',
      handle(async (req, res) => {
        const { userId: adminId } = authOf(res);
        const org = await ensureOrg(adminId);
        const teachers = await teacherRows(adminId);
        const teacherIds = teachers.map((row) => row.id);
        const TeacherStudent = teacherStudentModel();
        const studentLinks = teacherIds.length && TeacherStudent
          ? await TeacherStudent.find({ teacherId: { $in: teacherIds } }).select('studentId').lean()
          : [];
        const studentCount = new Set(studentLinks.map((link) => String(link.studentId))).size;
        const admin = await User.findById(adminId)
          .select('hasActiveSubscription subscriptionPlan')
          .lean();
        res.json({
          name: org.name,
          teacherLicenceLimit: org.teacherLicenceLimit,
          teacherLicenceUsed: teachers.length,
          teacherCount: teachers.length,
          classCount: teachers.filter((row) => row.classCode).length,
          studentCount,
          plan: admin?.subscriptionPlan ?? null,
          hasActiveSubscription: Boolean(admin?.hasActiveSubscription),
        });
      }),
    );

    router.patch(
      '/',
      validate({ body: patchOrgSchema }),
      handle(async (req, res) => {
        const { userId: adminId } = authOf(res);
        const org = await ensureOrg(adminId);
        const body = req.body as z.infer<typeof patchOrgSchema>;
        if (body.name) {
          org.name = body.name;
          await org.save();
          await User.updateOne({ _id: adminId }, { $set: { organisationName: body.name } });
        }
        res.json({ name: org.name, teacherLicenceLimit: org.teacherLicenceLimit });
      }),
    );

    router.get(
      '/teachers',
      handle(async (req, res) => {
        const { userId: adminId } = authOf(res);
        await ensureOrg(adminId);
        res.json({ teachers: await teacherRows(adminId) });
      }),
    );

    router.post(
      '/teachers',
      validate({ body: linkTeacherSchema }),
      handle(async (req, res) => {
        const { userId: adminId } = authOf(res);
        const org = await ensureOrg(adminId);
        const email = (req.body as z.infer<typeof linkTeacherSchema>).email.trim().toLowerCase();
        const teacher = await User.findOne({ email, role: 'teacher' }).select('name email').lean();
        if (!teacher) {
          throw new AppError(
            'SCHOOL_HUB_TEACHER_NOT_FOUND',
            404,
            'No teacher account found with that email. Ask them to sign up as a teacher first.',
          );
        }
        const teacherId = String(teacher._id);
        const existing = await SchoolTeacher.findOne({ adminId, teacherId }).lean();
        if (existing) {
          const [row] = (await teacherRows(adminId)).filter((item) => item.id === teacherId);
          res.status(200).json(row);
          return;
        }
        const used = await SchoolTeacher.countDocuments({ adminId });
        if (used >= org.teacherLicenceLimit) {
          throw new AppError(
            'SCHOOL_HUB_LICENCE_LIMIT',
            403,
            `You have used all ${org.teacherLicenceLimit} teacher licences.`,
          );
        }
        await SchoolTeacher.create({ adminId, teacherId });
        const [row] = (await teacherRows(adminId)).filter((item) => item.id === teacherId);
        res.status(201).json(row);
      }),
    );

    router.delete(
      '/teachers/:id',
      handle(async (req, res) => {
        const { userId: adminId } = authOf(res);
        const teacherId = String(req.params.id);
        if (!isValidObjectId(teacherId)) {
          throw new AppError('SCHOOL_HUB_TEACHER_NOT_FOUND', 404, 'Teacher not found.');
        }
        const deleted = await SchoolTeacher.findOneAndDelete({ adminId, teacherId });
        if (!deleted) {
          throw new AppError('SCHOOL_HUB_TEACHER_NOT_FOUND', 404, 'Teacher not found.');
        }
        res.status(204).send();
      }),
    );

    router.get(
      '/classes',
      handle(async (req, res) => {
        const { userId: adminId } = authOf(res);
        await ensureOrg(adminId);
        const teachers = await teacherRows(adminId);
        res.json({
          classes: teachers.map((teacher) => ({
            teacherId: teacher.id,
            teacherName: teacher.name,
            code: teacher.classCode,
            studentCount: teacher.studentCount,
          })),
        });
      }),
    );

    router.get(
      '/reports',
      handle(async (req, res) => {
        const { userId: adminId } = authOf(res);
        await ensureOrg(adminId);
        const teachers = await teacherRows(adminId);
        const teacherIds = teachers.map((row) => row.id);
        const TeacherStudent = teacherStudentModel();
        const links = teacherIds.length && TeacherStudent
          ? await TeacherStudent.find({ teacherId: { $in: teacherIds } }).lean()
          : [];
        const studentIds = [...new Set(links.map((link) => String(link.studentId)))];
        const users = studentIds.length
          ? await User.find({ _id: { $in: studentIds }, role: 'student' }).select('name email').lean()
          : [];
        const byId = new Map(users.map((user) => [String(user._id), user]));
        const progress = await progressForStudents(studentIds);
        const teacherNameByStudent = new Map<string, string>();
        const teacherById = new Map(teachers.map((row) => [row.id, row.name]));
        for (const link of links) {
          const studentId = String(link.studentId);
          const teacherName = teacherById.get(String(link.teacherId));
          if (teacherName && !teacherNameByStudent.has(studentId)) {
            teacherNameByStudent.set(studentId, teacherName);
          }
        }
        const students = studentIds
          .map((id) => {
            const user = byId.get(id);
            if (!user) return null;
            const row = progress.get(id);
            return {
              id,
              name: user.name || 'Student',
              email: user.email || '',
              teacherName: teacherNameByStudent.get(id) || 'Teacher',
              topicsCompleted: row?.topicsCompleted ?? 0,
              activitiesWeek: row?.activitiesWeek ?? 0,
              minutesWeek: row?.minutesWeek ?? 0,
            };
          })
          .filter((row): row is NonNullable<typeof row> => Boolean(row));
        res.json({ students });
      }),
    );

    app.use('/api/school', router);
  },
};
