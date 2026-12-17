import { useCallback, useState } from 'react';
import type { CurriculumLabels, CurriculumValue } from '../../core/curriculum';

export type CurriculumDraft = {
  value: CurriculumValue;
  labels: CurriculumLabels;
};

function readPersisted(key?: string): CurriculumDraft | null {
  if (!key || typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) as CurriculumDraft : null;
  } catch {
    return null;
  }
}

function writePersisted(key: string | undefined, draft: CurriculumDraft): void {
  if (!key || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    return;
  }
}

export function useCurriculumSelection(options?: {
  persistKey?: string;
  initial?: CurriculumDraft;
}): {
  draft: CurriculumDraft;
  setDraft: (next: CurriculumDraft) => void;
} {
  const [draft, setDraftState] = useState<CurriculumDraft>(() => (
    readPersisted(options?.persistKey) ?? options?.initial ?? { value: {}, labels: {} }
  ));

  const setDraft = useCallback((next: CurriculumDraft) => {
    setDraftState(next);
    writePersisted(options?.persistKey, next);
  }, [options?.persistKey]);

  return { draft, setDraft };
}
