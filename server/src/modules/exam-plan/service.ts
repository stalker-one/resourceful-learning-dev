import { AppError } from '../../core/errors/index.js';
import { ExamPlan, type ExamPlanDoc } from './model.js';
import { MAX_EXAMS, MAX_PLANS, type ExamBody, type PlanBody } from './schemas.js';

export type ExamView = {
  id: string;
  subject: string;
  paper: string;
  unitName: string;
  topic: string;
  date: string;
  startTime: string;
  durationMinutes: number;
};

export type PlanView = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  /** Empty until some device knows the learner's year. */
  keyStage: string;
  exams: ExamView[];
};

// An exam saved before #1157 has no unit or topic.
type ExamRow = Omit<ExamView, 'id' | 'paper' | 'unitName' | 'topic'> & {
  _id?: unknown;
  paper?: string | null;
  unitName?: string | null;
  topic?: string | null;
};

function view(plan: ExamPlanDoc): PlanView {
  const exams = (plan.exams ?? []) as unknown as ExamRow[];
  return {
    id: String(plan._id),
    name: plan.name,
    startDate: plan.startDate,
    endDate: plan.endDate,
    keyStage: plan.keyStage ?? '',
    exams: exams
      .map((exam) => ({
        id: String(exam._id),
        subject: exam.subject,
        paper: exam.paper ?? '',
        unitName: exam.unitName ?? '',
        topic: exam.topic ?? '',
        date: exam.date,
        startTime: exam.startTime,
        durationMinutes: exam.durationMinutes,
      }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)),
  };
}

// Somebody else's plan and no plan at all read the same: an id is not a way to find out.
const planNotFound = () => new AppError('EXAM_PLAN_NOT_FOUND', 404, 'That exam plan was not found.');
const examNotFound = () => new AppError('EXAM_PLAN_EXAM_NOT_FOUND', 404, 'That exam was not found.');

async function ownPlan(userId: string, id: string): Promise<ExamPlanDoc> {
  const plan = await ExamPlan.findOne({ _id: id, userId }).lean<ExamPlanDoc>();
  if (!plan) throw planNotFound();
  return plan;
}

function assertInside(plan: Pick<ExamPlanDoc, 'startDate' | 'endDate'>, date: string): void {
  if (date < plan.startDate || date > plan.endDate) {
    throw new AppError(
      'EXAM_PLAN_EXAM_OUTSIDE',
      400,
      'That date is outside this plan. Pick a day between its first and last exam, or edit the plan.',
    );
  }
}

export async function listPlans(userId: string): Promise<PlanView[]> {
  const plans = await ExamPlan.find({ userId }).sort({ startDate: 1, createdAt: 1 }).lean<ExamPlanDoc[]>();
  return plans.map(view);
}

export async function createPlan(userId: string, body: PlanBody): Promise<PlanView> {
  if ((await ExamPlan.countDocuments({ userId })) >= MAX_PLANS) {
    throw new AppError(
      'EXAM_PLAN_LIMIT',
      409,
      `You can keep up to ${MAX_PLANS} exam plans. Delete one you have finished with first.`,
    );
  }
  const plan = await ExamPlan.create({ userId, ...body, exams: [] });
  return view(plan.toObject() as unknown as ExamPlanDoc);
}

export async function updatePlan(userId: string, id: string, body: PlanBody): Promise<PlanView> {
  // Moving the dates must not leave an exam outside the plan, where no view would ever show it.
  // The check is part of the write, so an exam added at the same moment cannot slip past it.
  const outside = { $or: [{ date: { $lt: body.startDate } }, { date: { $gt: body.endDate } }] };
  const plan = await ExamPlan.findOneAndUpdate(
    { _id: id, userId, exams: { $not: { $elemMatch: outside } } },
    { $set: body },
    { returnDocument: 'after' },
  ).lean<ExamPlanDoc>();
  if (plan) return view(plan);
  await ownPlan(userId, id);
  throw new AppError(
    'EXAM_PLAN_EXAMS_OUTSIDE',
    409,
    'Some of your exams are outside those dates. Move or delete them first.',
  );
}

/** On its own, so a device filling it in cannot put back a name or a date another one changed. */
export async function setKeyStage(userId: string, id: string, keyStage: string): Promise<PlanView> {
  const plan = await ExamPlan.findOneAndUpdate(
    { _id: id, userId },
    { $set: { keyStage } },
    { returnDocument: 'after' },
  ).lean<ExamPlanDoc>();
  if (!plan) throw planNotFound();
  return view(plan);
}

export async function deletePlan(userId: string, id: string): Promise<void> {
  const gone = await ExamPlan.deleteOne({ _id: id, userId });
  if (gone.deletedCount === 0) throw planNotFound();
}

export async function addExam(userId: string, id: string, body: ExamBody): Promise<PlanView> {
  const plan = await ExamPlan.findOneAndUpdate(
    {
      _id: id,
      userId,
      startDate: { $lte: body.date },
      endDate: { $gte: body.date },
      [`exams.${MAX_EXAMS - 1}`]: { $exists: false },
    },
    { $push: { exams: body } },
    { returnDocument: 'after' },
  ).lean<ExamPlanDoc>();
  if (plan) return view(plan);
  assertInside(await ownPlan(userId, id), body.date);
  throw new AppError('EXAM_PLAN_EXAM_LIMIT', 409, `A plan can hold up to ${MAX_EXAMS} exams.`);
}

export async function updateExam(userId: string, id: string, examId: string, body: ExamBody): Promise<PlanView> {
  const plan = await ExamPlan.findOneAndUpdate(
    { _id: id, userId, startDate: { $lte: body.date }, endDate: { $gte: body.date }, 'exams._id': examId },
    { $set: { 'exams.$': { _id: examId, ...body } } },
    { returnDocument: 'after' },
  ).lean<ExamPlanDoc>();
  if (plan) return view(plan);
  assertInside(await ownPlan(userId, id), body.date);
  throw examNotFound();
}

export async function deleteExam(userId: string, id: string, examId: string): Promise<PlanView> {
  const plan = await ExamPlan.findOneAndUpdate(
    { _id: id, userId, 'exams._id': examId },
    { $pull: { exams: { _id: examId } } },
    { returnDocument: 'after' },
  ).lean<ExamPlanDoc>();
  if (plan) return view(plan);
  await ownPlan(userId, id);
  throw examNotFound();
}
