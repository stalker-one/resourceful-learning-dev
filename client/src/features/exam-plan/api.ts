import { apiRequest } from '../../core/api';
import type { ExamInput, ExamPlan, PlanInput, PlannerAccess } from './types';

const BASE = '/api/exam-plans';
const at = (...parts: string[]) => [BASE, ...parts.map(encodeURIComponent)].join('/');

export async function listExamPlans(): Promise<{ plans: ExamPlan[]; access: PlannerAccess }> {
  const body = await apiRequest<{ plans?: ExamPlan[]; access?: PlannerAccess }>(BASE);
  return {
    plans: Array.isArray(body?.plans) ? body.plans : [],
    access: body?.access === 'exam-years' ? 'exam-years' : 'everyone',
  };
}

export const createExamPlan = (input: PlanInput) =>
  apiRequest<ExamPlan>(BASE, { method: 'POST', body: JSON.stringify(input) });

export const updateExamPlan = (id: string, input: PlanInput) =>
  apiRequest<ExamPlan>(at(id), { method: 'PUT', body: JSON.stringify(input) });

export const setPlanKeyStage = (id: string, keyStage: string) =>
  apiRequest<ExamPlan>(at(id, 'key-stage'), { method: 'PUT', body: JSON.stringify({ keyStage }) });

export const deleteExamPlan = (id: string) => apiRequest<void>(at(id), { method: 'DELETE' });

export const addExam = (id: string, input: ExamInput) =>
  apiRequest<ExamPlan>(at(id, 'exams'), { method: 'POST', body: JSON.stringify(input) });

export const updateExam = (id: string, examId: string, input: ExamInput) =>
  apiRequest<ExamPlan>(at(id, 'exams', examId), { method: 'PUT', body: JSON.stringify(input) });

export const deleteExam = (id: string, examId: string) =>
  apiRequest<ExamPlan>(at(id, 'exams', examId), { method: 'DELETE' });
