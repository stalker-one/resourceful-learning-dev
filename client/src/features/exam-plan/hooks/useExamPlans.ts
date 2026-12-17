import { useCallback, useEffect, useState } from 'react';
import * as api from '../api';
import type { ExamInput, ExamPlan, PlanInput, PlannerAccess } from '../types';

const byStart = (plans: ExamPlan[]) => [...plans].sort((a, b) => a.startDate.localeCompare(b.startDate));

export function useExamPlans() {
  const [plans, setPlans] = useState<ExamPlan[]>([]);
  const [access, setAccess] = useState<PlannerAccess>('everyone');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const loaded = await api.listExamPlans();
      setPlans(byStart(loaded.plans));
      setAccess(loaded.access);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const put = useCallback((plan: ExamPlan) => {
    setPlans((list) => byStart([...list.filter((row) => row.id !== plan.id), plan]));
    return plan;
  }, []);

  // Only the key stage is taken from the answer: the page sends this on its own, and an exam added
  // meanwhile must not be put back to how it was.
  const setKeyStage = useCallback(async (id: string, keyStage: string) => {
    const saved = await api.setPlanKeyStage(id, keyStage);
    setPlans((list) => list.map((plan) => (plan.id === id ? { ...plan, keyStage: saved.keyStage } : plan)));
  }, []);

  return {
    plans,
    access,
    status,
    load,
    createPlan: (input: PlanInput) => api.createExamPlan(input).then(put),
    updatePlan: (id: string, input: PlanInput) => api.updateExamPlan(id, input).then(put),
    setKeyStage,
    deletePlan: async (id: string) => {
      await api.deleteExamPlan(id);
      setPlans((list) => list.filter((plan) => plan.id !== id));
    },
    addExam: (id: string, input: ExamInput) => api.addExam(id, input).then(put),
    updateExam: (id: string, examId: string, input: ExamInput) => api.updateExam(id, examId, input).then(put),
    deleteExam: (id: string, examId: string) => api.deleteExam(id, examId).then(put),
  };
}
