import { hubPathFor } from './roles';
import type { SessionRole } from './session';

/** Where a signed-in user lands when there is no `?next=`. */
export function landingFor(role?: SessionRole | null): string {
  return hubPathFor(role);
}

/** Only same-origin app paths are honoured (`/skill-quest?x=1`), never `//evil` or absolute URLs. */
export function isSafeNext(candidate: string | null | undefined): candidate is string {
  return typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//') && !candidate.startsWith('/\\');
}

/** Resolve the post-login destination: a safe `?next=` wins, otherwise the role landing page. */
export function resolveNext(search: string, role?: SessionRole | null): string {
  const next = new URLSearchParams(search).get('next');
  return isSafeNext(next) ? next : landingFor(role);
}

/** Build `/login?next=<current page>` so the flow returns here after signing in. */
export function loginPathFor(pathname: string, search = ''): string {
  return `/login?next=${encodeURIComponent(`${pathname}${search}`)}`;
}
