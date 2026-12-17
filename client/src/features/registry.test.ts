import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { RequirePlan } from '../core/features';
import { canonicalRole } from '../core/session';
import { buildNavEntries, buildNavItems, buildRoutes, registerFeature, resetRegistry } from './registry';

afterEach(() => {
  resetRegistry();
});

describe('feature registry', () => {
  it('puts a plan-gated page behind its plan, and leaves a free one alone (#564)', () => {
    registerFeature({
      key: 'paid-tool',
      routes: [{ path: '/paid-tool', element: 'PaidPage' }],
      navItems: [],
    });
    registerFeature({
      key: 'free-tool',
      routes: [{ path: '/free-tool', element: 'FreePage' }],
      navItems: [],
    });

    const routes = buildRoutes({
      'paid-tool': { enabled: true, plans: ['full-access'] },
      'free-tool': { enabled: true },
    });
    const paid = routes.find((route) => route.path === '/paid-tool')?.element as ReactElement;
    const free = routes.find((route) => route.path === '/free-tool')?.element;

    // A url is a url: typed or shared, the tool must not open for a plan that does not include it.
    expect(paid.type).toBe(RequirePlan);
    expect((paid.props as { plans: string[] }).plans).toEqual(['full-access']);
    // The Worksheet Builder's free allowance is the funnel, so nothing is wrapped there.
    expect(free).toBe('FreePage');
  });

  it('a page whose flag is off is Coming soon, plan or no plan', () => {
    registerFeature({
      key: 'later-tool',
      routes: [{ path: '/later-tool', element: 'LaterPage' }],
      navItems: [],
    });
    const route = buildRoutes({ 'later-tool': { enabled: false, plans: ['full-access'] } })
      .find((entry) => entry.path === '/later-tool');
    expect(route?.element).not.toBe('LaterPage');
    expect((route?.element as ReactElement).type).not.toBe(RequirePlan);
  });

  it('adds nav items only when the flag is on', () => {
    registerFeature({
      key: 'demo-tool',
      routes: [{ path: '/demo-tool', element: 'DemoPage' }],
      navItems: [{ label: 'Demo', path: '/demo-tool' }],
    });

    expect(buildNavItems({ 'demo-tool': { enabled: false } }).some((item) => item.path === '/demo-tool')).toBe(false);
    expect(buildNavItems({ 'demo-tool': { enabled: true } })).toEqual(
      expect.arrayContaining([{ label: 'Demo', path: '/demo-tool' }]),
    );
  });

  it('nav entries keep disabled features for a Coming soon badge but still drop other roles', () => {
    registerFeature({
      key: 'sample-tool',
      routes: [{ path: '/tools/sample', element: 'Sample' }],
      navItems: [{ label: 'Sample tool', path: '/tools/sample' }],
    });
    registerFeature({
      key: 'teacher-only',
      routes: [{ path: '/teacher-only', element: 'TeacherOnly' }],
      navItems: [{ label: 'Teacher only', path: '/teacher-only' }],
      roles: ['teacher'],
    });

    // Built-in features (tools-hub, worksheet-builder, …) are registered too; look only at the test ones.
    const testKeys = ['sample-tool', 'teacher-only'];
    const entries = buildNavEntries({ 'sample-tool': { enabled: false }, 'teacher-only': { enabled: true } }, 'student');
    expect(entries.filter((entry) => testKeys.includes(entry.featureKey))).toEqual([
      { label: 'Sample tool', path: '/tools/sample', featureKey: 'sample-tool', enabled: false },
    ]);
    expect(buildNavEntries({ 'sample-tool': { enabled: true } }, 'student').find((entry) => entry.featureKey === 'sample-tool')).toMatchObject({ enabled: true });
  });

  it('gives a legacy admin session everything a platform_admin sees', () => {
    // `/api/features` restricts the tools to the RBAC names; the legacy cookie says `admin`, which
    // is in none of them. The gate then dropped the entry instead of refusing it, so Worksheets
    // simply vanished from an admin's navigation (#235).
    const flags = {
      'worksheet-builder': { enabled: true, roles: ['teacher', 'school_admin', 'platform_admin'] },
      'tools-hub': { enabled: true },
    };

    const asAdmin = buildNavEntries(flags, canonicalRole('admin'));
    expect(asAdmin).toEqual(buildNavEntries(flags, 'platform_admin'));
    expect(asAdmin.some((entry) => entry.featureKey === 'worksheet-builder')).toBe(true);
    expect(buildRoutes(flags, canonicalRole('admin'))).toEqual(buildRoutes(flags, 'platform_admin'));

    // A role the catalogue really does exclude is still excluded.
    expect(
      buildNavEntries(flags, 'student').some((entry) => entry.featureKey === 'worksheet-builder'),
    ).toBe(false);
  });

  it('filters nav items by role', () => {
    registerFeature({
      key: 'teacher-tool',
      routes: [{ path: '/teacher-tool', element: 'TeacherPage' }],
      navItems: [{ label: 'Teacher tool', path: '/teacher-tool' }],
      roles: ['teacher'],
    });

    const flags = { 'teacher-tool': { enabled: true, roles: ['teacher'] } };
    expect(buildNavItems(flags)).toEqual([
      { label: 'Teacher tool', path: '/teacher-tool' },
    ]);
    expect(buildNavItems(flags, 'student')).toEqual([
      { label: 'Teacher tool', path: '/teacher-tool' },
    ]);
    expect(buildNavItems(flags, 'teacher')).toEqual([
      { label: 'Teacher tool', path: '/teacher-tool' },
    ]);
  });

  it('keeps the path and uses Coming soon when the flag is off', () => {
    registerFeature({
      key: 'demo-tool',
      routes: [{ path: '/demo-tool', element: 'DemoPage' }],
      navItems: [{ label: 'Demo', path: '/demo-tool' }],
    });

    const disabled = buildRoutes({ 'demo-tool': { enabled: false } });
    const disabledRoute = disabled.find((route) => route.path === '/demo-tool');
    expect(disabledRoute).toBeDefined();
    expect(disabledRoute?.element).not.toBe('DemoPage');

    const enabled = buildRoutes({ 'demo-tool': { enabled: true } });
    const enabledRoute = enabled.find((route) => route.path === '/demo-tool');
    expect(enabledRoute?.element).toBe('DemoPage');
  });

  it('passes the focused layout opt-in through to the router', () => {
    registerFeature({
      key: 'runner-tool',
      routes: [
        { path: '/runner', element: 'Picker' },
        { path: '/runner/:id', element: 'Runner', layout: 'focused', focus: { title: 'Runner', exitTo: '/runner' } },
      ],
      navItems: [],
    });
    const routes = buildRoutes({ 'runner-tool': { enabled: true } });
    expect(routes.find((route) => route.path === '/runner')).toMatchObject({ layout: 'product' });
    expect(routes.find((route) => route.path === '/runner/:id')).toMatchObject({ layout: 'focused', focus: { title: 'Runner', exitTo: '/runner' } });
  });

  it('keeps admin nav items off the public nav', () => {
    const flags = { 'tools-hub': { enabled: true } };
    expect(buildNavItems(flags, undefined, 'public').some((item) => item.path === '/admin/tools-hub')).toBe(false);
    expect(buildNavItems(flags, undefined, 'public')).toEqual(
      expect.arrayContaining([{ label: 'Tools & Games', path: '/tools', area: 'public' }]),
    );
    expect(buildNavItems(flags, undefined, 'admin')).toEqual(
      expect.arrayContaining([{ label: 'Tools Hub', path: '/admin/tools-hub', area: 'admin' }]),
    );
  });

  it('keeps the learner tools page on Coming soon when the hub flag is off', () => {
    const routes = buildRoutes({ 'tools-hub': { enabled: false } });
    expect(routes.some((route) => route.path === '/tools')).toBe(true);
    expect(routes.some((route) => route.path === '/admin/tools-hub')).toBe(true);
  });
});
