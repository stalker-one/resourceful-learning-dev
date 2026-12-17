import { describe, expect, it } from 'vitest';
import { buildAdminNav } from '../../core/shell/appNav';
import { DASHBOARD_TAB_REDIRECTS } from './utils';

const nav = buildAdminNav([]);
const item = (label: string) => nav.find((entry) => entry.label === label);

describe('admin nav', () => {
  it('keeps users and roles on the existing CRUD route', () => {
    expect(item('Users & roles')).toMatchObject({ to: '/admin/users' });
    expect(item('Users & roles')?.comingSoon).toBeFalsy();
  });

  it('marks sprint 2 shell entries as coming soon', () => {
    const sprint2 = ['Schools', 'Feature flags', 'Engine status'].map(item);
    expect(sprint2.map((entry) => entry?.to)).toEqual(['/admin/schools', '/admin/feature-flags', '/admin/engine-status']);
    expect(sprint2.every((entry) => entry?.comingSoon)).toBe(true);
  });

  it('highlights Manage Packs for a pack being edited', () => {
    const manage = item('Manage Packs');
    expect(manage?.isActive?.({ pathname: '/admin/packs/abc123', search: '' })).toBe(true);
    expect(manage?.isActive?.({ pathname: '/admin/packs', search: '' })).toBe(false);
  });
});

describe('dashboard tab redirects', () => {
  it('sends leftover dashboard tabs to their new pages', () => {
    expect(DASHBOARD_TAB_REDIRECTS.Users).toBe('/admin/users');
    expect(DASHBOARD_TAB_REDIRECTS.Resources).toBe('/admin/resources');
    expect(DASHBOARD_TAB_REDIRECTS.Flashcards).toBe('/admin/flashcards');
    expect(DASHBOARD_TAB_REDIRECTS.Quizzes).toBe('/admin/skill-quest');
    expect(DASHBOARD_TAB_REDIRECTS.Grades).toBe('/admin/content');
  });
});
