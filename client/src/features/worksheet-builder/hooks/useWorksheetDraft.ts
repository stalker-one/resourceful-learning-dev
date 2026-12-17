import { useCallback, useState } from 'react';
import { EMPTY_DRAFT, type WorksheetDraft } from '../types';

export const DRAFT_KEY = 'worksheet-builder.draft';

function readDraft(): WorksheetDraft {
  if (typeof sessionStorage === 'undefined') return { ...EMPTY_DRAFT };
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? { ...EMPTY_DRAFT, ...JSON.parse(raw) as WorksheetDraft } : { ...EMPTY_DRAFT };
  } catch {
    return { ...EMPTY_DRAFT };
  }
}

function writeDraft(draft: WorksheetDraft): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    return;
  }
}

export function useWorksheetDraft() {
  const [draft, setDraftState] = useState<WorksheetDraft>(readDraft);

  const setDraft = useCallback((next: WorksheetDraft | ((current: WorksheetDraft) => WorksheetDraft)) => {
    setDraftState((current) => {
      const value = typeof next === 'function' ? next(current) : next;
      writeDraft(value);
      return value;
    });
  }, []);

  return { draft, setDraft };
}
