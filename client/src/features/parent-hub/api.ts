import type {
  ChildDetail,
  ChildSettingsInput,
  ChildSummary,
  ChildrenResponse,
  NewChildInput,
  NewChildResponse,
  SwitchResponse,
  TemporaryPasswordResponse,
  YearGroupOption,
} from './types';
import { rememberStudyGoal } from '../../core/studyGoal';
import {
  addLocalChild,
  deleteLocalChild,
  getLocalChild,
  listLocalFamily,
  resetLocalChildPassword,
  toSummary,
  updateLocalChild,
} from './localFamily';

function mirrorChildGoal(child: { id: string; weeklyGoalMinutes: number }) {
  rememberStudyGoal(child.id, child.weeklyGoalMinutes, 'parent');
}

export class ParentHubError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'ParentHubError';
  }
}

/** Express 404 or requireFeature NOT_FOUND — no parent-hub module mounted yet (#318). */
export function isParentHubApiUnavailable(err: unknown): boolean {
  return err instanceof ParentHubError && (err.status === 404 || err.code === 'NOT_FOUND');
}

const SWITCH_UNAVAILABLE =
  "We can't open their account yet. You can still add children and manage settings from here.";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new ParentHubError(
      response.status,
      body?.code ?? 'PARENT_HUB_REQUEST_FAILED',
      body?.message ?? `Parent Hub request failed (${response.status})`,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function listChildren(parentId: string): Promise<ChildrenResponse> {
  try {
    const data = await request<ChildrenResponse>('/api/parent/children');
    data.children.forEach(mirrorChildGoal);
    return data;
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      const children = listLocalFamily(parentId).map(toSummary);
      children.forEach(mirrorChildGoal);
      return { children };
    }
    throw err;
  }
}

export async function getChild(parentId: string, id: string): Promise<ChildDetail> {
  try {
    const child = await request<ChildDetail>(`/api/parent/children/${encodeURIComponent(id)}`);
    mirrorChildGoal(child);
    return child;
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      const local = getLocalChild(parentId, id);
      if (local) {
        mirrorChildGoal(local);
        return local;
      }
    }
    throw err;
  }
}

export async function addChild(parentId: string, input: NewChildInput): Promise<NewChildResponse> {
  try {
    const created = await request<NewChildResponse>('/api/parent/children', { method: 'POST', body: JSON.stringify(input) });
    mirrorChildGoal(created);
    return created;
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      const created = addLocalChild(parentId, input);
      mirrorChildGoal(created);
      return created;
    }
    throw err;
  }
}

export async function updateChild(parentId: string, id: string, input: ChildSettingsInput): Promise<ChildSummary> {
  try {
    const saved = await request<ChildSummary>(`/api/parent/children/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    mirrorChildGoal(saved);
    return saved;
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      const saved = updateLocalChild(parentId, id, input);
      if (saved) {
        mirrorChildGoal(saved);
        return saved;
      }
    }
    throw err;
  }
}

export async function switchToChild(id: string, password: string): Promise<SwitchResponse> {
  try {
    return await request<SwitchResponse>(`/api/parent/children/${encodeURIComponent(id)}/session`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      throw new ParentHubError(503, 'PARENT_HUB_UNAVAILABLE', SWITCH_UNAVAILABLE);
    }
    throw err;
  }
}

/** Restore the parent session that opened this child (httpOnly `rl_parent_return` cookie). */
export async function returnToParent(): Promise<{ redirectTo: string }> {
  try {
    return await request<{ redirectTo: string }>('/api/parent/session/return', { method: 'POST' });
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      throw new ParentHubError(
        503,
        'PARENT_HUB_UNAVAILABLE',
        'We could not return to the parent account. Sign in as the parent instead.',
      );
    }
    throw err;
  }
}

/** Parent sets or resets a child's password. Shown once in the UI. */
export async function resetChildPassword(
  parentId: string,
  id: string,
  password?: string,
): Promise<TemporaryPasswordResponse> {
  try {
    return await request<TemporaryPasswordResponse>(
      `/api/parent/children/${encodeURIComponent(id)}/password`,
      { method: 'POST', body: JSON.stringify(password ? { password } : {}) },
    );
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      const local = resetLocalChildPassword(parentId, id, password);
      if (local) return local;
      throw new ParentHubError(404, 'PARENT_HUB_CHILD_NOT_FOUND', 'Child not found.');
    }
    throw err;
  }
}

export async function deleteChild(parentId: string, id: string): Promise<void> {
  try {
    await request<void>(`/api/parent/children/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (err) {
    if (isParentHubApiUnavailable(err)) {
      if (deleteLocalChild(parentId, id)) return;
      throw new ParentHubError(404, 'PARENT_HUB_CHILD_NOT_FOUND', 'Child not found.');
    }
    throw err;
  }
}

/** Year groups come from the Resource Hub mirror via the curriculum proxy, never a hardcoded list. */
export async function listYearGroups(): Promise<YearGroupOption[]> {
  const stages = await request<YearGroupOption[]>('/api/curriculum/key-stages');
  const lists = await Promise.all(
    stages.map((stage) =>
      request<YearGroupOption[]>(`/api/curriculum/years?keyStage=${encodeURIComponent(stage.id)}`),
    ),
  );
  const seen = new Set<string>();
  const years: YearGroupOption[] = [];
  for (const list of lists) {
    for (const year of list) {
      if (seen.has(year.id)) continue;
      seen.add(year.id);
      years.push(year);
    }
  }
  return years;
}
