/**
 * Classrooms link existing student accounts to a teacher via a unique code (#499, #30).
 * One student user id — many classroom memberships; joining never creates a new student.
 */

import { Router } from 'express';
import { z } from 'zod';
import {
  classroomLimitForTeacher,
  SCHOOL_PRO_TEACHER_PLAN,
  studentsPerClassroomLimit,
  type TeacherClassroomTier,
} from '../../core/accountPlans/config.js';
import { authOf, requireAuth, requireRole } from '../../core/auth/middleware.js';
import { AppError } from '../../core/errors/index.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { validate } from '../../core/validation/index.js';
import User from '../../legacy/models/User.js';
import type { ServerModule } from '../types.js';
import { ParentChild } from '../parent-hub/model.js';
import { Classroom, ClassroomMember, buildDisplayClassCode } from './model.js';
import { isValidObjectId } from 'mongoose';

/** Year groups offered on the Create Class form (#1049). */
export const CLASS_YEAR_GROUPS = ['EYFS', 'KS1', 'KS2', 'KS3', 'KS4', 'GCSE', 'A Level'] as const;

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  subject: z.string().trim().max(60).optional(),
  yearGroup: z.enum(CLASS_YEAR_GROUPS).optional(),
});

const renameSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

const joinSchema = z.object({
  code: z.string().trim().min(4).max(24),
});

function normalizeClassCode(raw: string): string {
  return raw.trim().toUpperCase();
}

async function teacherTier(userId: string, role?: string): Promise<TeacherClassroomTier> {
  if (role === 'school_admin' || role === 'platform_admin') return 'school';
  const user = await User.findById(userId).select('subscriptionPlan hasActiveSubscription').lean();
  if (
    user?.hasActiveSubscription
    && user.subscriptionPlan === SCHOOL_PRO_TEACHER_PLAN
  ) {
    return 'school';
  }
  return 'individual';
}

const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export const classroomsModule: ServerModule = {
  key: 'classrooms',
  mount(app, ctx) {
    void ctx;
    const router = Router();
    const authed: RequestHandler = requireAuth({ config: ctx.config, cache: ctx.cache });

    router.post(
      '/classrooms',
      authed,
      requireRole('teacher', 'school_admin'),
      validate({ body: createSchema }),
      handle(async (req, res) => {
        const auth = authOf(res);
        const tier = await teacherTier(auth.userId, auth.role);
        const limit = classroomLimitForTeacher(tier);
        const count = await Classroom.countDocuments({ teacherId: auth.userId });
        if (count >= limit) {
          throw new AppError(
            'CLASSROOM_LIMIT',
            403,
            tier === 'school'
              ? `You can create up to ${limit} classrooms on your school membership.`
              : 'Individual teacher access includes one classroom. Upgrade to school membership for more.',
          );
        }
        const { name, subject, yearGroup } = req.body as z.infer<typeof createSchema>;
        const teacherUser = await User.findById(auth.userId).select('name').lean();
        let code = buildDisplayClassCode(teacherUser?.name || 'Teacher');
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const clash = await Classroom.findOne({ code }).select('_id').lean();
          if (!clash) break;
          code = buildDisplayClassCode(teacherUser?.name || 'Teacher');
        }
        const classroom = await Classroom.create({
          teacherId: auth.userId,
          name,
          code,
          maxStudents: studentsPerClassroomLimit(),
          subject: subject ?? '',
          yearGroup: yearGroup ?? '',
        });
        res.status(201).json({
          id: classroom._id.toString(),
          name: classroom.name,
          code: classroom.code,
          maxStudents: classroom.maxStudents,
          subject: classroom.subject ?? '',
          yearGroup: classroom.yearGroup ?? '',
        });
      }),
    );

    router.get(
      '/classrooms',
      authed,
      requireRole('teacher', 'school_admin'),
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const rooms = await Classroom.find({ teacherId }).sort({ createdAt: 1 }).lean();
        const counts = await ClassroomMember.aggregate<{ _id: typeof rooms[0]['_id']; n: number }>([
          { $match: { classroomId: { $in: rooms.map((r) => r._id) } } },
          { $group: { _id: '$classroomId', n: { $sum: 1 } } },
        ]);
        const byRoom = new Map(counts.map((row) => [String(row._id), row.n]));
        res.json({
          classrooms: rooms.map((room) => ({
            id: String(room._id),
            name: room.name,
            code: room.code,
            maxStudents: room.maxStudents,
            studentCount: byRoom.get(String(room._id)) ?? 0,
            subject: room.subject ?? '',
            yearGroup: room.yearGroup ?? '',
          })),
        });
      }),
    );

    router.get(
      '/classrooms/:id/students',
      authed,
      requireRole('teacher', 'school_admin'),
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const classroomId = String(req.params.id);
        if (!isValidObjectId(classroomId)) {
          throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        }
        const classroom = await Classroom.findOne({ _id: classroomId, teacherId }).lean();
        if (!classroom) throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        const memberships = await ClassroomMember.find({ classroomId }).sort({ createdAt: 1 }).lean();
        const studentIds = memberships.map((m) => m.studentId);
        const users = studentIds.length
          ? await User.find({ _id: { $in: studentIds }, role: 'student' }).select('name email').lean()
          : [];
        const parentLinks = studentIds.length
          ? await ParentChild.find({ userId: { $in: studentIds } }).select('userId yearGroup').lean()
          : [];
        const yearByStudent = new Map(parentLinks.map((l) => [String(l.userId), l.yearGroup]));
        const byId = new Map(users.map((u) => [String(u._id), u]));
        res.json({
          classroom: {
            id: String(classroom._id),
            name: classroom.name,
            code: classroom.code,
            maxStudents: classroom.maxStudents,
          },
          students: memberships
            .map((m) => {
              const user = byId.get(String(m.studentId));
              if (!user) return null;
              return {
                id: String(user._id),
                name: user.name || 'Student',
                email: user.email || '',
                yearGroup: yearByStudent.get(String(user._id)) || '',
                joinedAt: (m as { createdAt?: Date }).createdAt?.toISOString() ?? null,
              };
            })
            .filter(Boolean),
        });
      }),
    );

    router.post(
      '/classrooms/:id/reset-code',
      authed,
      requireRole('teacher', 'school_admin'),
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const classroomId = String(req.params.id);
        if (!isValidObjectId(classroomId)) {
          throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        }
        const classroom = await Classroom.findOne({ _id: classroomId, teacherId });
        if (!classroom) throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        const teacherUser = await User.findById(teacherId).select('name').lean();
        let code = buildDisplayClassCode(teacherUser?.name || 'Teacher');
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const clash = await Classroom.findOne({ code, _id: { $ne: classroom._id } }).select('_id').lean();
          if (!clash) break;
          code = buildDisplayClassCode(teacherUser?.name || 'Teacher');
        }
        classroom.code = code;
        await classroom.save();
        res.json({
          id: classroom._id.toString(),
          name: classroom.name,
          code: classroom.code,
          maxStudents: classroom.maxStudents,
        });
      }),
    );

    router.patch(
      '/classrooms/:id',
      authed,
      requireRole('teacher', 'school_admin'),
      validate({ body: renameSchema }),
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const classroomId = String(req.params.id);
        if (!isValidObjectId(classroomId)) {
          throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        }
        const classroom = await Classroom.findOne({ _id: classroomId, teacherId });
        if (!classroom) throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        const { name } = req.body as z.infer<typeof renameSchema>;
        classroom.name = name;
        await classroom.save();
        const studentCount = await ClassroomMember.countDocuments({ classroomId: classroom._id });
        res.json({
          id: classroom._id.toString(),
          name: classroom.name,
          code: classroom.code,
          maxStudents: classroom.maxStudents,
          studentCount,
        });
      }),
    );

    router.delete(
      '/classrooms/:id',
      authed,
      requireRole('teacher', 'school_admin'),
      handle(async (req, res) => {
        const { userId: teacherId } = authOf(res);
        const classroomId = String(req.params.id);
        if (!isValidObjectId(classroomId)) {
          throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        }
        const classroom = await Classroom.findOne({ _id: classroomId, teacherId });
        if (!classroom) throw new AppError('CLASSROOM_NOT_FOUND', 404, 'Class not found.');
        await ClassroomMember.deleteMany({ classroomId: classroom._id });
        await classroom.deleteOne();
        res.status(204).send();
      }),
    );

    router.get(
      '/classrooms/memberships',
      authed,
      requireRole('student'),
      handle(async (_req, res) => {
        const { userId: studentId } = authOf(res);
        const memberships = await ClassroomMember.find({ studentId }).sort({ createdAt: 1 }).lean();
        const roomIds = memberships.map((m) => m.classroomId);
        const rooms = roomIds.length
          ? await Classroom.find({ _id: { $in: roomIds } }).select('name code teacherId').lean()
          : [];
        const teacherIds = [...new Set(rooms.map((r) => String(r.teacherId)))];
        const teachers = teacherIds.length
          ? await User.find({ _id: { $in: teacherIds } }).select('name').lean()
          : [];
        const teacherNameById = new Map(teachers.map((t) => [String(t._id), t.name ?? 'Teacher']));
        const byId = new Map(rooms.map((r) => [String(r._id), r]));
        res.json({
          classrooms: memberships
            .map((m) => {
              const room = byId.get(String(m.classroomId));
              if (!room) return null;
              return {
                id: String(room._id),
                name: room.name,
                code: room.code,
                teacherName: teacherNameById.get(String(room.teacherId)) ?? 'Teacher',
                joinedAt: (m as { createdAt?: Date }).createdAt?.toISOString() ?? null,
              };
            })
            .filter(Boolean),
        });
      }),
    );

    router.post(
      '/classrooms/join',
      authed,
      requireRole('student'),
      validate({ body: joinSchema }),
      handle(async (req, res) => {
        const { userId: studentId } = authOf(res);
        const code = normalizeClassCode((req.body as z.infer<typeof joinSchema>).code);
        const classroom = await Classroom.findOne({ code }).lean();
        if (!classroom) {
          throw new AppError('CLASSROOM_CODE_INVALID', 404, 'That class code is not valid. Check with your teacher.');
        }
        const teacher = await User.findById(classroom.teacherId).select('name').lean();
        const teacherName = teacher?.name ?? 'Teacher';
        const existing = await ClassroomMember.findOne({
          classroomId: classroom._id,
          studentId,
        }).lean();
        if (existing) {
          res.status(200).json({
            id: String(classroom._id),
            name: classroom.name,
            code: classroom.code,
            teacherName,
            alreadyMember: true,
          });
          return;
        }
        const memberCount = await ClassroomMember.countDocuments({ classroomId: classroom._id });
        if (memberCount >= classroom.maxStudents) {
          throw new AppError('CLASSROOM_FULL', 403, 'This class is full (30 students). Ask your teacher to make room.');
        }
        await ClassroomMember.create({ classroomId: classroom._id, studentId });
        res.status(201).json({
          id: String(classroom._id),
          name: classroom.name,
          code: classroom.code,
          teacherName,
          alreadyMember: false,
        });
      }),
    );

    app.use('/api', router);
  },
};
