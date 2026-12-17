/**
 * Game integration (#993): the screen admins and the game developer share, the developer's own
 * sign-in, and the student's "allow this game" page.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/msw/server';
import { GameIntegrationPanel } from '../components/GameIntegrationPanel';
import GameAuthorizePage from '../pages/GameAuthorizePage';
import GameDeveloperPage from '../pages/GameDeveloperPage';

const session = vi.hoisted(() => ({
  value: { status: 'authenticated', user: { id: 'u1', displayName: 'AmaanK', role: 'student' } } as {
    status: string;
    user: { id: string; displayName: string; role: string } | null;
  },
}));

vi.mock('../../../core/session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../core/session')>();
  return {
    ...actual,
    useSession: () => ({ ...session.value, refresh: vi.fn(), signOut: vi.fn() }),
  };
});

const REDIRECT = 'https://game.example.com/cb';

function overview(role: 'admin' | 'developer') {
  return {
    role,
    apiBase: 'https://rl.example.com/api/v1/game',
    signInUrl: 'https://rl.example.com/game/authorize',
    settings: {
      gameName: 'Word Blaster',
      redirectUris: [REDIRECT],
      signupUrl: '',
      signupUrlInUse: 'https://rl.example.com/signup?from=game',
      tokenTtlHours: 168,
      rules: { xpPerGame: 5, xpPerCorrectAnswer: 2, maxXpPerGame: 50, dailyCap: 100, weeklyCap: 400 },
    },
    keys: [{ id: 'k1', name: 'Game server', prefix: 'ab12cd34', active: true, lastUsedAt: null, createdAt: null }],
    testAccounts: [],
    developers: [],
  };
}

let saved: unknown[] = [];

beforeEach(() => {
  saved = [];
  session.value = { status: 'authenticated', user: { id: 'u1', displayName: 'AmaanK', role: 'student' } };
});
afterEach(() => vi.restoreAllMocks());

function consoleAs(role: 'admin' | 'developer') {
  server.use(
    http.get('*/api/game-console/overview', () => HttpResponse.json(overview(role))),
    http.patch('*/api/game-console/settings', async ({ request }) => {
      saved.push(await request.json());
      return HttpResponse.json({ ok: true });
    }),
    http.post('*/api/game-console/keys', () =>
      HttpResponse.json({ id: 'k2', name: 'New', prefix: 'zz', active: true, lastUsedAt: null, createdAt: null, key: 'rl_live_secret' }, { status: 201 }),
    ),
    http.post('*/api/game-console/test-accounts', () =>
      HttpResponse.json({ id: 't1', email: 'game-test-1@test.resourcefullearning.invalid', password: 'Pw!7', displayName: 'GameTest1' }, { status: 201 }),
    ),
    http.post('*/api/game-console/developers', () =>
      HttpResponse.json({ id: 'd1', email: 'dev@game.example.com', name: 'Dev', password: 'DevPw!7' }, { status: 201 }),
    ),
  );
}

describe('the game integration screen', () => {
  it('gives an admin everything, and shows keys and passwords once', async () => {
    consoleAs('admin');
    const user = userEvent.setup();
    render(<GameIntegrationPanel />);

    expect(await screen.findByRole('heading', { name: /Connection/ })).toBeVisible();
    for (const step of ['Connection', 'API keys for the game', 'Sign-in .through the RL', 'Sign-in, profile and XP endpoints', 'XP rules', 'Test accounts', 'Sign-up link for guests', 'Game developer login']) {
      expect(screen.getByRole('heading', { name: new RegExp(step) })).toBeVisible();
    }
    expect(screen.getByText('https://rl.example.com/api/v1/game')).toBeVisible();
    const endpoints = within(screen.getByRole('list', { name: 'Endpoints' }));
    expect(endpoints.getAllByRole('listitem')).toHaveLength(7);
    // Sign-in and sign-up on the game's own screens (#1174).
    expect(endpoints.getByText('https://rl.example.com/api/v1/game/login')).toBeVisible();
    expect(endpoints.getByText('https://rl.example.com/api/v1/game/signup')).toBeVisible();

    await user.type(screen.getByLabelText('New key name'), 'New');
    await user.click(screen.getByRole('button', { name: 'Create key' }));
    expect(await screen.findByText('rl_live_secret')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Create test student' }));
    expect(await screen.findByText('game-test-1@test.resourcefullearning.invalid')).toBeVisible();

    await user.type(screen.getByLabelText('Developer email'), 'dev@game.example.com');
    await user.click(screen.getByRole('button', { name: 'Create login' }));
    expect(await screen.findByText('DevPw!7')).toBeVisible();

    const daily = screen.getByLabelText('Daily cap (game XP)');
    await user.clear(daily);
    await user.type(daily, '60');
    await user.click(screen.getByRole('button', { name: 'Save XP rules' }));
    await waitFor(() => expect(saved).toContainEqual(expect.objectContaining({ rules: expect.objectContaining({ dailyCap: 60 }) })));
  });

  it('lets the game developer change only their own parts', async () => {
    consoleAs('developer');
    const user = userEvent.setup();
    render(<GameIntegrationPanel />);
    await screen.findByRole('heading', { name: /Connection/ });

    expect(screen.getByLabelText('Daily cap (game XP)')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save XP rules' })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Game developer login/ })).toBeNull();

    const addresses = screen.getByLabelText(/Addresses students may be sent back to/);
    await user.type(addresses, '\nhttp://localhost:3000/cb');
    await user.click(screen.getByRole('button', { name: 'Save addresses' }));
    await waitFor(() => expect(saved).toContainEqual({ redirectUris: [REDIRECT, 'http://localhost:3000/cb'] }));
  });
});

describe('the game developer portal', () => {
  it('signs the developer in to the screen', async () => {
    let signedIn = false;
    server.use(
      http.get('*/api/game-console/me', () =>
        signedIn ? HttpResponse.json({ role: 'developer', id: 'd1', email: 'dev@game.example.com' }) : HttpResponse.json({ code: 'UNAUTHORIZED', message: 'Sign in first' }, { status: 401 }),
      ),
      http.post('*/api/game-console/login', () => {
        signedIn = true;
        return HttpResponse.json({ role: 'developer' });
      }),
    );
    consoleAs('developer');
    const user = userEvent.setup();
    render(<GameDeveloperPage />);
    await user.type(await screen.findByLabelText('Email'), 'dev@game.example.com');
    await user.type(screen.getByLabelText('Password'), 'DevPw!7');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: /Connection/ })).toBeVisible();
  });
});

function renderAuthorize(query: string) {
  return render(
    <MemoryRouter initialEntries={[`/game/authorize?${query}`]}>
      <Routes>
        <Route path="/game/authorize" element={<GameAuthorizePage />} />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('a student signing in to a game', () => {
  it('asks the student to allow the game, then sends them back with the code', async () => {
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign } as Location);
    server.use(
      http.get('*/api/game/authorize', () => HttpResponse.json({ gameName: 'Word Blaster', allowed: true })),
      http.post('*/api/game/authorize', () => HttpResponse.json({ redirectTo: `${REDIRECT}?code=abc&state=s1` })),
    );
    const user = userEvent.setup();
    renderAuthorize(`redirect_uri=${encodeURIComponent(REDIRECT)}&state=s1`);

    expect(await screen.findByRole('heading', { name: 'Play Word Blaster as AmaanK?' })).toBeVisible();
    expect(screen.getByText(/will not see your password/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Allow and play' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(`${REDIRECT}?code=abc&state=s1`));
  });

  it('refuses an address the game has not registered', async () => {
    server.use(http.get('*/api/game/authorize', () => HttpResponse.json({ gameName: 'Word Blaster', allowed: false })));
    renderAuthorize(`redirect_uri=${encodeURIComponent('https://evil.example.com')}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('has not registered');
    expect(screen.queryByRole('button', { name: 'Allow and play' })).toBeNull();
  });

  it('sends a signed-out student to sign in first, and back here after', async () => {
    session.value = { status: 'anonymous', user: null };
    server.use(http.get('*/api/game/authorize', () => HttpResponse.json({ gameName: 'Word Blaster', allowed: true })));
    renderAuthorize(`redirect_uri=${encodeURIComponent(REDIRECT)}`);
    expect(await screen.findByText('Login page')).toBeVisible();
  });
});
