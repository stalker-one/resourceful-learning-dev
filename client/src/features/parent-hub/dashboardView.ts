import type { ChildSummary } from './types';

type QuerySlice = {
  isLoading: boolean;
  isError: boolean;
  isSuccess: boolean;
  data?: ChildSummary[];
};

export type ParentDashboardView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'empty' }
  | { kind: 'ready'; list: ChildSummary[]; staleError: boolean };

/**
 * Parent Hub body: one state only.
 *
 * React Query keeps the last good family when a later refetch fails. Showing the full-page
 * "couldn't load" empty state on top of those cards is the glitch parents hit after a blip.
 */
export function parentDashboardView(query: QuerySlice): ParentDashboardView {
  const list = query.data ?? [];
  if (list.length > 0) {
    return { kind: 'ready', list, staleError: query.isError };
  }
  if (query.isLoading) return { kind: 'loading' };
  if (query.isError) return { kind: 'error' };
  if (query.isSuccess) return { kind: 'empty' };
  return { kind: 'loading' };
}
