import type {
  ModerationSuggestion,
  SuggestionComment,
  SuggestionTab,
  SuggestionsResponse,
  ToolSuggestion,
} from './types';

export class ToolSuggestionsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ToolSuggestionsError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new ToolSuggestionsError(
      response.status,
      body?.code ?? 'TOOL_SUGGESTIONS_FAILED',
      body?.message ?? `Request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function listSuggestions(tab: SuggestionTab, cursor?: string): Promise<SuggestionsResponse> {
  const params = new URLSearchParams({ tab });
  if (cursor) params.set('cursor', cursor);
  return request(`/api/tool-suggestions?${params}`);
}

export function submitSuggestion(body: string): Promise<ToolSuggestion> {
  return request('/api/tool-suggestions', { method: 'POST', body: JSON.stringify({ body }) });
}

export function toggleUpvote(id: string): Promise<ToolSuggestion> {
  return request(`/api/tool-suggestions/${encodeURIComponent(id)}/upvote`, { method: 'POST' });
}

export function listComments(id: string): Promise<{ items: SuggestionComment[] }> {
  return request(`/api/tool-suggestions/${encodeURIComponent(id)}/comments`);
}

export function postComment(id: string, body: string): Promise<SuggestionComment> {
  return request(`/api/tool-suggestions/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export function listForModeration(): Promise<{ items: ModerationSuggestion[] }> {
  return request('/api/admin/tool-suggestions');
}

export function moderateSuggestion(
  id: string,
  patch: { status?: string; moderated?: boolean },
): Promise<ModerationSuggestion> {
  return request(`/api/admin/tool-suggestions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function moderateComment(id: string, hidden: boolean): Promise<SuggestionComment> {
  return request(`/api/admin/tool-suggestions/comments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ hidden }),
  });
}
