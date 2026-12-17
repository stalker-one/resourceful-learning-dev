import { describe, expect, it } from 'vitest';
import { parentDashboardView } from '../dashboardView';
import type { ChildSummary } from '../types';

const child = { id: 'child_mia', name: 'Mia Khan' } as ChildSummary;

describe('parentDashboardView', () => {
  it('shows only the load error when nothing has loaded', () => {
    expect(parentDashboardView({ isLoading: false, isError: true, isSuccess: false })).toEqual({
      kind: 'error',
    });
  });

  it('keeps the family when a later refresh fails', () => {
    expect(
      parentDashboardView({ isLoading: false, isError: true, isSuccess: false, data: [child] }),
    ).toEqual({ kind: 'ready', list: [child], staleError: true });
  });

  it('does not stack loading skeletons on a loaded family', () => {
    expect(
      parentDashboardView({ isLoading: true, isError: false, isSuccess: false, data: [child] }),
    ).toEqual({ kind: 'ready', list: [child], staleError: false });
  });

  it('shows the empty invite only after a successful empty load', () => {
    expect(parentDashboardView({ isLoading: false, isError: false, isSuccess: true, data: [] })).toEqual({
      kind: 'empty',
    });
  });
});
