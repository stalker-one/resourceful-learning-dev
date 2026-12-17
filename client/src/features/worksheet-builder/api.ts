/**
 * Worksheet Builder API client with react-query hooks.
 *
 * Typed on the server's zod schemas (server/src/modules/worksheets/schemas.ts)
 * and aligned with the engine's WorksheetDocument contract.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { apiDocument, apiRequest, ApiRequestError, downloadBlob, useSse, type SseEvent } from '../../core/api';
import { resolvedMinutes } from './estimate';
import type {
  CreateWorksheetResponse,
  PrintedSheet,
  QuestionMix,
  QuotaResponse,
  WorksheetDocument,
  WorksheetDoneEvent,
  WorksheetDraft,
  WorksheetFailedEvent,
  WorksheetInput,
  WorksheetListItem,
  WorksheetListQuery,
  WorksheetListResponse,
  WorksheetProgressEvent,
  WorksheetRecord,
} from './types';

// ---------- Query keys ----------

export const worksheetKeys = {
  all: ['worksheets'] as const,
  lists: () => [...worksheetKeys.all, 'list'] as const,
  list: (query: WorksheetListQuery) => [...worksheetKeys.lists(), query] as const,
  details: () => [...worksheetKeys.all, 'detail'] as const,
  detail: (id: string) => [...worksheetKeys.details(), id] as const,
  quota: () => [...worksheetKeys.all, 'quota'] as const,
};

// ---------- Payload helpers ----------

/** The wire's single `questionMix` from the two controls the design shows. */
export function questionMixOf(draft: Pick<WorksheetDraft, 'questionStyle' | 'mixTypes'>): QuestionMix {
  if (draft.mixTypes) return draft.questionStyle === 'smart' ? 'rl_recommended' : 'mixed';
  return draft.questionStyle === 'exam' ? 'exam_style' : draft.questionStyle === 'practice' ? 'short' : 'rl_recommended';
}

export function toCreatePayload(draft: WorksheetDraft): WorksheetInput {
  const curriculum = draft.curriculum;
  /*
   * A topic **or** a unit (#1124).
   *
   * #1109 made a whole-unit worksheet work — the engine builds the context from the unit, the
   * server stores a row without a topic, and the form stopped asking for one. This line was
   * missed, and it is the last gate before the request: a unit-only draft walked the whole form
   * and then died here with "Curriculum is incomplete (CREATE_FAILED)", which is the error the
   * work was meant to remove. Nothing caught it because the only test here asserted the throw.
   */
  if (
    !curriculum.keyStage ||
    !curriculum.yearGroup ||
    !curriculum.subjectId ||
    (!curriculum.topicId && !curriculum.unitId)
  ) {
    throw new Error('Curriculum is incomplete');
  }
  return {
    curriculum: {
      keyStage: curriculum.keyStage,
      yearGroup: curriculum.yearGroup,
      subjectId: curriculum.subjectId,
      unitId: curriculum.unitId,
      topicId: curriculum.topicId,
      skill: curriculum.skill,
      examBoard: curriculum.examBoard,
    },
    purpose: draft.purpose,
    lengthMinutes: resolvedMinutes(draft),
    difficulty: draft.difficulty,
    questionMix: questionMixOf(draft),
    include: draft.include,
    style: draft.style,
    notes: draft.notes,
    weakAreas: Boolean(curriculum.weakAreas),
  };
}

// ---------- API functions ----------

export async function createWorksheet(input: WorksheetInput): Promise<CreateWorksheetResponse> {
  return apiRequest<CreateWorksheetResponse>('/api/worksheets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getWorksheet(id: string): Promise<WorksheetRecord> {
  return apiRequest<WorksheetRecord>(`/api/worksheets/${encodeURIComponent(id)}`);
}

export async function listWorksheets(query: WorksheetListQuery = {}): Promise<WorksheetListResponse> {
  const params = new URLSearchParams();
  if (query.scope) params.set('scope', query.scope);
  if (query.status) params.set('status', query.status);
  if (query.subjectId) params.set('subjectId', String(query.subjectId));
  if (query.keyStage) params.set('keyStage', query.keyStage);
  if (query.yearGroup) params.set('yearGroup', query.yearGroup);
  if (query.q) params.set('q', query.q);
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  const qs = params.toString();
  return apiRequest<WorksheetListResponse>(`/api/worksheets${qs ? `?${qs}` : ''}`);
}

/**
 * The worksheet as the printer will lay it out — the same HTML the PDF is made from, and how
 * many pages it comes to.
 *
 * The count is the renderer's own, read from `X-Page-Count`: a browser paginates HTML only when
 * it prints it, so a preview showing this markup has no page count of its own to report (#298).
 */
export async function getWorksheetHtml(id: string, answers = false): Promise<PrintedSheet> {
  const query = answers ? '?answers=true' : '';
  const { text, headers } = await apiDocument(`/api/worksheets/${encodeURIComponent(id)}/html${query}`);
  const pages = Number(headers.get('X-Page-Count'));
  return { html: text, pages: Number.isInteger(pages) && pages > 0 ? pages : null };
}

export async function deleteWorksheet(id: string): Promise<void> {
  return apiRequest<void>(`/api/worksheets/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** Rename: the questions are the engine's, the name on the list is the teacher's (#191). */
export async function renameWorksheet(id: string, title: string): Promise<WorksheetListItem> {
  return apiRequest<WorksheetListItem>(`/api/worksheets/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
}

export async function getQuota(): Promise<QuotaResponse> {
  return apiRequest<QuotaResponse>('/api/worksheets/quota');
}

export async function downloadWorksheetPdf(id: string, answers: boolean): Promise<void> {
  const slug = id.slice(-8);
  const filename = answers ? `worksheet-${slug}-answers.pdf` : `worksheet-${slug}.pdf`;
  return downloadBlob(`/api/worksheets/${encodeURIComponent(id)}/pdf?answers=${answers}`, filename);
}

// ---------- React Query hooks ----------

export function useWorksheetList(query: WorksheetListQuery = {}) {
  return useQuery({
    queryKey: worksheetKeys.list(query),
    queryFn: () => listWorksheets(query),
  });
}

export function useWorksheet(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: worksheetKeys.detail(id),
    queryFn: () => getWorksheet(id),
    enabled: options?.enabled ?? true,
    refetchInterval: (query) => {
      // Keep polling while running
      const data = query.state.data;
      if (data && (data.status === 'queued' || data.status === 'running')) {
        return 2000;
      }
      return false;
    },
  });
}

export function useWorksheetHtml(id: string, answers: boolean, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['worksheet-html', id, answers],
    queryFn: () => getWorksheetHtml(id, answers),
    enabled: options?.enabled !== false && Boolean(id),
    staleTime: 5 * 60 * 1000,
  });
}

export function useQuota() {
  return useQuery({
    queryKey: worksheetKeys.quota(),
    queryFn: getQuota,
    staleTime: 60_000, // 1 minute
  });
}

export function useCreateWorksheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: WorksheetInput) => createWorksheet(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: worksheetKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: worksheetKeys.quota() });
    },
  });
}

export function useRenameWorksheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => renameWorksheet(id, title),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: worksheetKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: worksheetKeys.detail(id) });
    },
  });
}

export function useDeleteWorksheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteWorksheet(id),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: worksheetKeys.lists() });
      void queryClient.removeQueries({ queryKey: worksheetKeys.detail(id) });
    },
  });
}

// ---------- SSE progress hook ----------

type GenerationState = {
  status: 'idle' | 'connecting' | 'generating' | 'ready' | 'failed';
  worksheetId: string | null;
  stage: string;
  percent: number;
  error: { code: string; message: string } | null;
  document: WorksheetDocument | null;
};

type UseWorksheetGenerationOptions = {
  onReady?: (worksheetId: string, document: WorksheetDocument) => void;
  onFailed?: (error: { code: string; message: string }) => void;
};

export function useWorksheetGeneration(options: UseWorksheetGenerationOptions = {}) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<GenerationState>({
    status: 'idle',
    worksheetId: null,
    stage: 'context',
    percent: 0,
    error: null,
    document: null,
  });
  // The SSE callbacks run outside React's render, so they read the latest state from a ref.
  const stateRef = useRef(state);
  stateRef.current = state;

  const handleEvent = useCallback(
    (event: SseEvent<WorksheetProgressEvent | WorksheetDoneEvent | WorksheetFailedEvent>) => {
      if (event.event === 'progress') {
        const data = event.data as WorksheetProgressEvent;
        setState((s) => ({
          ...s,
          status: 'generating',
          stage: data.stage ?? s.stage,
          percent: data.percent ?? s.percent,
        }));
      }
    },
    [],
  );

  const handleComplete = useCallback(
    (event: SseEvent<WorksheetProgressEvent | WorksheetDoneEvent | WorksheetFailedEvent>) => {
      if (event.event === 'ready' || event.event === 'done') {
        const data = event.data as WorksheetDoneEvent;
        const doc = data.document ?? null;
        // The record carries its own id, so the caller is told even if this fires before the
        // create response has settled into state; notifying outside the updater keeps the state
        // function pure (React may run it twice).
        const readyId = (data as { id?: string }).id ?? stateRef.current.worksheetId;
        setState((prev) => ({
          ...prev,
          worksheetId: readyId ?? prev.worksheetId,
          status: 'ready',
          stage: 'complete',
          percent: 100,
          document: doc,
        }));
        if (readyId) options.onReady?.(readyId, doc as WorksheetDocument);
        void queryClient.invalidateQueries({ queryKey: worksheetKeys.lists() });
      } else if (event.event === 'failed' || event.event === 'error' || event.event === 'cancelled') {
        const data = event.data as WorksheetFailedEvent;
        const error = data.error ?? { code: 'GENERATION_FAILED', message: 'Generation failed' };
        setState((s) => ({
          ...s,
          status: 'failed',
          error,
        }));
        options.onFailed?.(error);
      }
    },
    [queryClient, options],
  );

  const { close } = useSse<WorksheetProgressEvent | WorksheetDoneEvent | WorksheetFailedEvent>({
    url: state.worksheetId ? `/api/worksheets/${state.worksheetId}/events` : '',
    enabled: state.status === 'connecting' || state.status === 'generating',
    onEvent: handleEvent,
    onComplete: handleComplete,
    onError: (err) => {
      setState((s) => ({
        ...s,
        status: 'failed',
        error: { code: 'SSE_ERROR', message: err.message },
      }));
    },
  });

  const createMutation = useCreateWorksheet();

  const start = useCallback(
    async (draft: WorksheetDraft) => {
      setState({
        status: 'connecting',
        worksheetId: null,
        stage: 'context',
        percent: 5,
        error: null,
        document: null,
      });

      try {
        const input = toCreatePayload(draft);
        const result = await createMutation.mutateAsync(input);
        setState((s) => ({
          ...s,
          worksheetId: result.id,
          status: 'generating',
          stage: 'drafting',
          percent: 10,
        }));
      } catch (err) {
        const error =
          err instanceof ApiRequestError
            ? { code: err.code, message: err.message }
            : { code: 'CREATE_FAILED', message: err instanceof Error ? err.message : 'Could not create worksheet' };
        setState((s) => ({
          ...s,
          status: 'failed',
          error,
        }));
        options.onFailed?.(error);
      }
    },
    [createMutation, options],
  );

  const cancel = useCallback(() => {
    close();
    setState({
      status: 'idle',
      worksheetId: null,
      stage: 'context',
      percent: 0,
      error: null,
      document: null,
    });
  }, [close]);

  const reset = useCallback(() => {
    setState({
      status: 'idle',
      worksheetId: null,
      stage: 'context',
      percent: 0,
      error: null,
      document: null,
    });
  }, []);

  return {
    ...state,
    isGenerating: state.status === 'connecting' || state.status === 'generating',
    start,
    cancel,
    reset,
  };
}

// ---------- Error helpers ----------

export function isQuotaError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.isQuotaExceeded;
}

export function isValidationError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.isValidationError;
}

export function isUnavailableError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.isUnavailable;
}

export function isOutputRejectedError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.isOutputRejected;
}

// ---------- Legacy exports (for backwards compatibility) ----------

/** @deprecated Use useWorksheetGeneration instead */
export function listenWorksheetProgress(
  id: string,
  onEvent: (event: string, data: unknown) => void,
): () => void {
  const source = new EventSource(`/api/worksheets/${id}/events`, { withCredentials: true });
  const handle = (event: MessageEvent) => {
    let data: unknown = event.data;
    try {
      data = JSON.parse(String(event.data));
    } catch {
      data = event.data;
    }
    onEvent(event.type, data);
  };
  source.addEventListener('progress', handle);
  source.addEventListener('done', handle);
  source.addEventListener('ready', handle);
  source.addEventListener('failed', handle);
  source.onerror = () => {
    source.close();
  };
  return () => source.close();
}
