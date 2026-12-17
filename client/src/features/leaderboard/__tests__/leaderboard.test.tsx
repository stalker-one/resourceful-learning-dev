/** @vitest-environment jsdom */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeaderboardBoard, LeaderboardPrivacy } from '../types';

const api = vi.hoisted(() => ({
  fetchBoard: vi.fn(),
  savePrivacy: vi.fn(),
  saveFriends: vi.fn(),
}));

vi.mock('../api', () => api);

vi.mock('../../../core/session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core/session')>();
  return {
    ...actual,
    useSession: () => ({
      status: 'authenticated',
      user: { id: 'usr_mock_student', name: 'Amaan Khan', role: 'student' },
      refresh: async () => null,
      signOut: async () => {},
    }),
  };
});

import LeaderboardPage from '../pages/LeaderboardPage';

const privacy: LeaderboardPrivacy = { all: true, year: true, class: true };

function boardFor(scope: LeaderboardBoard['scope']): LeaderboardBoard {
  const hidden = scope !== 'friends' && privacy[scope === 'all' ? 'all' : scope] === false;
  const entries = [
    { id: 'stu_1', displayName: 'Amina', avatar: '', rank: 1, xp: 1840 },
    { id: 'stu_2', displayName: 'Noah', avatar: '', rank: 2, xp: 1620 },
    { id: 'stu_3', displayName: 'Zara', avatar: '', rank: 3, xp: 1510 },
    { id: 'usr_mock_student', displayName: 'Amaan Khan', avatar: '', rank: 4, xp: 1240 },
  ];
  return {
    scope,
    viewer: 'student',
    subjectId: 'usr_mock_student',
    subjectName: 'Amaan Khan',
    yearLabel: 'Year 7',
    entries: hidden ? entries.filter((row) => row.id !== 'usr_mock_student') : entries,
    me: {
      id: 'usr_mock_student',
      displayName: 'Amaan Khan',
      avatar: '',
      rank: hidden ? null : 4,
      xp: 1240,
      hidden,
    },
    child: null,
    privacy: { ...privacy },
    watchables: [],
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/leaderboard']}>
      <Routes>
        <Route path="/leaderboard" element={<LeaderboardPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Student Leaderboards', () => {
  beforeEach(() => {
    privacy.all = true;
    privacy.year = true;
    privacy.class = true;
    api.fetchBoard.mockReset();
    api.savePrivacy.mockReset();
    api.saveFriends.mockReset();
    api.fetchBoard.mockImplementation(async (scope: LeaderboardBoard['scope']) => boardFor(scope));
    api.savePrivacy.mockImplementation(async (patch: Partial<LeaderboardPrivacy>) => {
      Object.assign(privacy, patch);
      return { privacy: { ...privacy } };
    });
    api.saveFriends.mockResolvedValue({ friendIds: [] });
  });

  it('renders categories, podium ranks and the logged-in student', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Student Leaderboards' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Friends/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /My Class/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /My Year/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All Students/ })).toBeInTheDocument();
    expect(await screen.findAllByText('Amina')).not.toHaveLength(0);
    expect(screen.getByText(/Amaan Khan \(You\)/)).toBeInTheDocument();
    expect(screen.getByText('Your rank')).toBeInTheDocument();
    expect(screen.getAllByText(/1,240 XP/).length).toBeGreaterThan(0);
    expect(screen.getByText('Privacy and safety')).toBeInTheDocument();
    expect(screen.getByText('Parent and teacher controls')).toBeInTheDocument();
    expect(screen.getByText('Student-only XP')).toBeInTheDocument();
  });

  it('switches category without leaving the page', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Student Leaderboards' });
    await user.click(screen.getByRole('button', { name: 'All Students' }));
    expect(await screen.findByRole('heading', { name: 'All Students' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Student Leaderboards' })).toBeInTheDocument();
  });

  it('hides the student after they turn off All Students', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByText('Amina');
    await user.click(screen.getByRole('switch', { name: 'All Students' }));
    await waitFor(() => expect(api.savePrivacy).toHaveBeenCalledWith({ all: false }));
    await user.click(screen.getByRole('button', { name: 'All Students' }));
    expect(await screen.findByText(/Hidden from this board/)).toBeInTheDocument();
    expect(screen.queryByText(/Amaan Khan \(You\)/)).not.toBeInTheDocument();
  });
});
