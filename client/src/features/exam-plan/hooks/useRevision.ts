import { useCallback, useEffect, useMemo, useState } from 'react';
import { addRevisionPlan, getRevisionPlans, removeRevisionPlan, updateRevisionPlan } from '../../../utils/profile.js';
import { EXAM_PLAN_SOURCE, revisionBetween, type StoredSession } from '../revision';
import type { RevisionInput } from '../types';

/**
 * The revision this tool added, for the weeks of a plan.
 *
 * Sessions live on the learner's Revision Planner, not in a copy: one added here is on the profile
 * calendar straight away, and one ticked there is done here. `core/revisionPlans` keeps that
 * planner on the account. The profile calendar shows everything; this page shows only what was
 * planned here, without homework or sessions added from the profile or Skill Quest (#1230).
 */
export function useRevision(span: { startDate: string; endDate: string } | null) {
  const [sessions, setSessions] = useState<StoredSession[]>(() => getRevisionPlans() as StoredSession[]);

  useEffect(() => {
    const onPlans = () => setSessions(getRevisionPlans() as StoredSession[]);
    onPlans();
    window.addEventListener('profile:plans', onPlans);
    return () => window.removeEventListener('profile:plans', onPlans);
  }, []);

  const startDate = span?.startDate ?? '';
  const endDate = span?.endDate ?? '';
  const items = useMemo(
    () => (startDate && endDate ? revisionBetween(sessions, { startDate, endDate }) : []),
    [sessions, startDate, endDate],
  );

  const add = useCallback((input: RevisionInput) => {
    addRevisionPlan({ ...input, type: 'other', activity: 'Revision', source: EXAM_PLAN_SOURCE });
  }, []);
  const update = useCallback((id: string, input: RevisionInput) => {
    updateRevisionPlan(id, input);
  }, []);
  const setDone = useCallback((id: string, completed: boolean) => {
    updateRevisionPlan(id, { completed });
  }, []);
  const remove = useCallback((id: string) => {
    removeRevisionPlan(id);
  }, []);

  return { items, add, update, setDone, remove };
}
