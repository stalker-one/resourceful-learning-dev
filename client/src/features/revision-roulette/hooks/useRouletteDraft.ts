import { useCallback, useState } from 'react';
import { DRAFT_KEY, EMPTY_DRAFT, type RouletteDraft } from '../types';

function readDraft(): RouletteDraft {
  if (typeof sessionStorage === 'undefined') return { ...EMPTY_DRAFT };
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? { ...EMPTY_DRAFT, ...JSON.parse(raw) as RouletteDraft } : { ...EMPTY_DRAFT };
  } catch {
    return { ...EMPTY_DRAFT };
  }
}

function writeDraft(draft: RouletteDraft): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    return;
  }
}

export function useRouletteDraft() {
  const [draft, setDraftState] = useState<RouletteDraft>(readDraft);

  const setDraft = useCallback((next: RouletteDraft | ((current: RouletteDraft) => RouletteDraft)) => {
    setDraftState((current) => {
      const value = typeof next === 'function' ? next(current) : next;
      writeDraft(value);
      return value;
    });
  }, []);

  return { draft, setDraft };
}
