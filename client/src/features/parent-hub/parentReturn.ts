export const PARENT_RETURN_STORAGE_KEY = 'rl.parent-return';
export const PARENT_RETURN_OPEN = 'parent-return:open';

export type ParentReturn = {
  email: string;
  name: string;
};

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Remember the parent label so the account menu can offer Back to parent account. */
export function rememberParentReturn(parent: { email?: string | null; name?: string | null }): void {
  const email = String(parent.email || '').trim();
  const name = String(parent.name || '').trim() || 'Parent';
  const store = storage();
  if (!store || !email) return;
  store.setItem(PARENT_RETURN_STORAGE_KEY, JSON.stringify({ email, name } satisfies ParentReturn));
}

export function readParentReturn(): ParentReturn | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(PARENT_RETURN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ParentReturn;
    const email = String(parsed?.email || '').trim();
    if (!email) return null;
    return { email, name: String(parsed.name || '').trim() || 'Parent' };
  } catch {
    return null;
  }
}

export function clearParentReturn(): void {
  storage()?.removeItem(PARENT_RETURN_STORAGE_KEY);
}

export function requestParentReturn(): void {
  window.dispatchEvent(new Event(PARENT_RETURN_OPEN));
}
