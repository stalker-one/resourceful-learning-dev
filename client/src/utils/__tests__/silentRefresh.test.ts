/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The access token lasts fifteen minutes. When it runs out mid-session the API client should
 * rotate it and retry once, so nothing the learner is doing is interrupted (ADR-0004).
 */

type FetchCall = { url: string; init?: RequestInit };

let calls: FetchCall[];
let responses: Array<() => Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  vi.resetModules();
  calls = [];
  responses = [];
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const next = responses.shift();
    return Promise.resolve(next ? next() : jsonResponse({}, 500));
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('silent refresh', () => {
  it('rotates the session once and retries the call that met the 401', async () => {
    const { getPublicKeyStages } = await import('../api.js');
    responses = [
      () => jsonResponse({ message: 'Unauthorized' }, 401),
      () => jsonResponse({ success: true }),
      () => jsonResponse([{ id: 'KS3', name: 'KS3' }]),
    ];

    const result = await getPublicKeyStages();
    expect(result).toEqual([{ id: 'KS3', name: 'KS3' }]);
    expect(calls.map((call) => call.url)).toEqual([
      '/api/key-stages',
      '/api/auth/refresh',
      '/api/key-stages',
    ]);
    expect(calls[1].init?.method).toBe('POST');
  });

  it('does not treat a dropped refresh as a signed-out session', async () => {
    const { authMe } = await import('../api.js');
    responses = [
      () => jsonResponse({ message: 'Unauthorized' }, 401),
      () => { throw new TypeError('Failed to fetch'); },
    ];

    await expect(authMe({ skipCache: true })).rejects.toMatchObject({ transient: true });
    expect(calls.map((call) => call.url)).toEqual(['/api/auth/me', '/api/auth/refresh']);
  });

  it('gives up when the refresh itself fails, and does not loop', async () => {
    const { getPublicKeyStages } = await import('../api.js');
    responses = [
      () => jsonResponse({ message: 'Unauthorized' }, 401),
      () => jsonResponse({ message: 'Unauthorized' }, 401),
    ];

    await expect(getPublicKeyStages()).rejects.toThrow();
    expect(calls.map((call) => call.url)).toEqual(['/api/key-stages', '/api/auth/refresh']);
  });

  it('refreshes for /api/auth/me too — that is where an expired token usually shows up', async () => {
    const { authMe } = await import('../api.js');
    responses = [
      () => jsonResponse({ loggedIn: false }, 401),
      () => jsonResponse({ success: true }),
      () => jsonResponse({ loggedIn: true, user: { email: 'learner@example.test' } }),
    ];

    const me = await authMe({ skipCache: true });
    expect(me).toMatchObject({ loggedIn: true });
    expect(calls.map((call) => call.url)).toEqual(['/api/auth/me', '/api/auth/refresh', '/api/auth/me']);
  });

  it('never tries to refresh a sign-in or the refresh call itself', async () => {
    const { authLogin } = await import('../api.js');
    responses = [() => jsonResponse({ message: 'Email or password is incorrect' }, 401)];

    await expect(authLogin('a@b.test', 'wrong')).rejects.toThrow();
    expect(calls.map((call) => call.url)).toEqual(['/api/auth/login']);
  });
});
