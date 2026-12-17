import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import type { ExamInput, ExamPlan, PlanInput } from '../types';

const seed = (): ExamPlan[] => [
  {
    id: 'plan_gcse',
    name: 'Final GCSE Exams',
    startDate: '2027-05-10',
    endDate: '2027-06-18',
    exams: [
      { id: 'exam_maths', subject: 'Mathematics', paper: 'Paper 1 - Non-calculator', date: '2027-05-10', startTime: '09:00', durationMinutes: 90 },
      { id: 'exam_biology', subject: 'Biology', paper: 'Paper 1', date: '2027-05-11', startTime: '13:30', durationMinutes: 105 },
      { id: 'exam_english', subject: 'English Literature', paper: 'Paper 1', date: '2027-05-13', startTime: '09:00', durationMinutes: 105 },
      { id: 'exam_chemistry', subject: 'Chemistry', paper: 'Paper 1', date: '2027-05-14', startTime: '09:00', durationMinutes: 105 },
      { id: 'exam_history', subject: 'History', paper: 'Paper 1', date: '2027-05-14', startTime: '13:30', durationMinutes: 75 },
      { id: 'exam_physics', subject: 'Physics', paper: 'Paper 1', date: '2027-05-17', startTime: '09:00', durationMinutes: 105 },
      { id: 'exam_geography', subject: 'Geography', paper: 'Paper 1', date: '2027-06-18', startTime: '09:00', durationMinutes: 90 },
    ],
  },
];

let plans = seed();
let next = 1;

export function resetExamPlanMocks(): void {
  plans = seed();
  next = 1;
}

const missing = () => HttpResponse.json({ code: 'EXAM_PLAN_NOT_FOUND', message: 'That exam plan was not found.' }, { status: 404 });

function change(id: unknown, edit: (plan: ExamPlan) => ExamPlan, status = 200) {
  const plan = plans.find((row) => row.id === id);
  if (!plan) return missing();
  const edited = edit(plan);
  plans = plans.map((row) => (row.id === id ? edited : row));
  return HttpResponse.json(edited, { status });
}

export const examPlanHandlers = [
  http.get(api('/api/exam-plans'), () => HttpResponse.json({ plans, access: 'everyone' })),
  http.post(api('/api/exam-plans'), async ({ request }) => {
    const plan: ExamPlan = { ...((await request.json()) as PlanInput), id: `plan_${next++}`, exams: [] };
    plans = [...plans, plan];
    return HttpResponse.json(plan, { status: 201 });
  }),
  http.put(api('/api/exam-plans/:id'), async ({ params, request }) => {
    const input = (await request.json()) as PlanInput;
    return change(params.id, (plan) => ({ ...plan, ...input }));
  }),
  http.put(api('/api/exam-plans/:id/key-stage'), async ({ params, request }) => {
    const { keyStage } = (await request.json()) as { keyStage: string };
    return change(params.id, (plan) => ({ ...plan, keyStage }));
  }),
  http.delete(api('/api/exam-plans/:id'), ({ params }) => {
    plans = plans.filter((plan) => plan.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(api('/api/exam-plans/:id/exams'), async ({ params, request }) => {
    const input = (await request.json()) as ExamInput;
    return change(params.id, (plan) => ({ ...plan, exams: [...plan.exams, { ...input, id: `exam_${next++}` }] }), 201);
  }),
  http.put(api('/api/exam-plans/:id/exams/:examId'), async ({ params, request }) => {
    const input = (await request.json()) as ExamInput;
    return change(params.id, (plan) => ({
      ...plan,
      exams: plan.exams.map((exam) => (exam.id === params.examId ? { ...input, id: exam.id } : exam)),
    }));
  }),
  http.delete(api('/api/exam-plans/:id/exams/:examId'), ({ params }) =>
    change(params.id, (plan) => ({ ...plan, exams: plan.exams.filter((exam) => exam.id !== params.examId) }))),
];
