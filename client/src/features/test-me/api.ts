import type {
  HistoryItem,
  MarkResult,
  PickerState,
  TestResults,
  TestSession,
  WeakTopic,
} from './types';

/** The server's error envelope — `{ code, message, details?, requestId }`. */
export class TestMeError extends Error {
  readonly code: string;

  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'TestMeError';
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new TestMeError(
      body?.code ?? 'TEST_ME_REQUEST_FAILED',
      body?.message ?? `Test Me request failed (${response.status})`,
      response.status,
    );
  }
  return response.json() as Promise<T>;
}

export function startSession(picker: PickerState): Promise<TestSession> {
  return request('/api/test-me/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      curriculum: picker.mode === 'weaknesses' ? undefined : picker.curriculum,
      labels: picker.labels,
      mode: picker.mode,
      count: picker.count,
      difficulty: picker.difficulty,
    }),
  });
}

export function getSession(id: string): Promise<TestSession> {
  return request(`/api/test-me/sessions/${id}`);
}

export function submitAnswer(
  sessionId: string,
  questionId: string,
  answer: string,
  elapsed?: number,
): Promise<MarkResult> {
  return request(`/api/test-me/sessions/${sessionId}/answers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionId, answer, seconds: elapsed }),
  });
}

export function getResults(sessionId: string): Promise<TestResults> {
  return request(`/api/test-me/sessions/${sessionId}/results`);
}

export function getHistory(limit = 3): Promise<{ items: HistoryItem[] }> {
  return request(`/api/test-me/history?limit=${limit}`);
}

export function getWeakTopics(): Promise<{ items: WeakTopic[] }> {
  return request('/api/test-me/weaknesses');
}

/** Turns a failure into something a learner can act on. */
export function describeError(error: unknown): { title: string; message: string } {
  const code = error instanceof TestMeError ? error.code : '';
  const message = error instanceof Error ? error.message : '';
  switch (code) {
    case 'TEST_ME_INVALID_CURRICULUM':
      return {
        title: 'That topic is not in the curriculum yet',
        message: `${message} Pick another topic and try again.`,
      };
    case 'TEST_ME_NO_TOPICS':
      return {
        title: 'Nothing to test yet',
        message: 'Answer a few questions first and your weak spots will show up here.',
      };
    case 'TEST_ME_EMPTY_POOL':
    case 'TOOL_OUTPUT_REJECTED':
      return {
        title: 'No questions passed our checks',
        message: `${message} Try a different topic while we look at this one.`,
      };
    case 'LLM_NOT_CONFIGURED':
      return { title: 'The question writer is not switched on', message: 'No language model is configured here yet.' };
    case 'ENGINE_UNAVAILABLE':
    case 'ENGINE_TIMEOUT':
      return { title: 'The question writer is busy', message: 'It did not answer in time. Try again in a moment.' };
    default:
      return { title: 'Could not start the test', message: message || 'Something went wrong on our side.' };
  }
}
