/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockState, resetLessonStudioMocks } from '../mock/handlers';
import { greetingFor, initialsOf, percent } from '../lib';
import { renderStudio } from './helpers';

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Samina Haq' } }),
}));

beforeEach(() => {
  resetLessonStudioMocks();
});

afterEach(() => {
  cleanup();
});

describe('LessonStudio shell', () => {
  it('shows the studio menu, the teacher and the private workspace until a school is named', async () => {
    renderStudio();
    const menu = screen.getAllByRole('navigation', { name: 'LessonStudio pages' })[0];
    expect(within(menu).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
    // Teaching comes before Planning (#1267).
    const order = within(menu)
      .getAllByRole('link')
      .map((link) => link.textContent ?? '')
      .filter((label) => /^(Today|Class Profiles|My Timetable|Lesson Evaluations|Lesson Planner|My Lessons|Schemes of Learning|My Schemes of Learning|Templates)$/.test(label));
    expect(order).toEqual(['Today', 'Class Profiles', 'My Timetable', 'Lesson Evaluations', 'Lesson Planner', 'My Lessons', 'Schemes of Learning', 'My Schemes of Learning', 'Templates']);
    expect(within(screen.getByRole('navigation', { name: 'LessonStudio tabs' })).getAllByRole('link').map((link) => link.textContent)).toEqual(
      expect.arrayContaining(['Home', 'Plan', 'Timetable', 'Classes']),
    );
    expect(screen.getAllByText('Samina Haq')[0]).toBeInTheDocument();
    expect(screen.getAllByText('Private teaching workspace')[0]).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'LessonStudio tabs' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Resourceful Learning/ })).toHaveAttribute('href', '/');
  });

  it('opens the menu as a drawer on small screens and closes it with Escape', async () => {
    const { user } = renderStudio();
    await user.click(screen.getByRole('button', { name: 'Open the LessonStudio menu' }));
    expect(screen.getByRole('dialog', { name: 'LessonStudio menu' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'LessonStudio menu' })).not.toBeInTheDocument();
  });

  it('makes initials from a name', () => {
    expect(initialsOf('Samina Haq')).toBe('SH');
    expect(initialsOf('Cher')).toBe('C');
    expect(initialsOf('')).toBe('LS');
  });
});

describe('Today', () => {
  it('greets the teacher and shows live figures, all zero before anything is set up', async () => {
    renderStudio();
    expect(await screen.findByRole('heading', { level: 1, name: /, Samina$/ })).toBeInTheDocument();
    const stats = screen.getByRole('list', { name: 'Your day in numbers' });
    expect(within(stats).getByText('Lessons today')).toBeInTheDocument();
    expect(within(stats).getByText('0 of 0')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Lessons ready this week' })).toHaveAttribute('value', '0');
    expect(screen.getByText('No lessons on your timetable yet')).toBeInTheDocument();
  });

  it('asks for the teaching profile until it is saved', async () => {
    renderStudio();
    expect(await screen.findByText(/Set up your teaching profile once/)).toBeInTheDocument();
    cleanup();
    mockState.profile = { ...mockState.profile, saved: true };
    renderStudio();
    await screen.findByRole('heading', { level: 1, name: /Samina/ });
    expect(screen.queryByText(/Set up your teaching profile once/)).not.toBeInTheDocument();
  });

  it('picks the greeting from the hour and rounds progress', () => {
    expect(greetingFor(8)).toBe('Good morning');
    expect(greetingFor(13)).toBe('Good afternoon');
    expect(greetingFor(19)).toBe('Good evening');
    expect(percent(9, 12)).toBe(75);
    expect(percent(3, 0)).toBe(0);
  });
});

describe('My Teaching Profile', () => {
  it('saves another curriculum by name, and the sidebar shows the school', async () => {
    const { user } = renderStudio('/lesson-studio/profile');
    await screen.findByRole('heading', { name: 'My Teaching Profile' });
    await user.type(screen.getByLabelText('School or workspace name'), 'SGA');
    await user.click(screen.getByRole('radio', { name: /Another curriculum/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Curriculum' }), 'UAE Ministry of Education');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText(/Profile saved/)).toBeInTheDocument();
    expect(mockState.profile).toMatchObject({ schoolName: 'SGA', curriculumKind: 'other', curriculumName: 'UAE Ministry of Education', saved: true });
    await waitFor(() => expect(screen.getAllByText('SGA')[0]).toBeInTheDocument());
  });

  it('asks for a name when "Another" curriculum is typed in empty', async () => {
    const { user } = renderStudio('/lesson-studio/profile');
    await screen.findByRole('heading', { name: 'My Teaching Profile' });
    await user.click(screen.getByRole('radio', { name: /Another curriculum/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Curriculum' }), 'custom');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Name the curriculum you teach.')).toBeInTheDocument();
    expect(mockState.profile.saved).toBe(false);
  });
});
