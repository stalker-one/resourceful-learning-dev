/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authLogin, authLogout, authMe, getTopics, resetApiCache } from '../api.js';

/**
 * The cache used to be keyed by url alone, so it had no idea whose answers it held (#602).
 * These are the three ways that showed up as "my account is not the one I logged in with".
 *
 * The cached endpoint these drive through is `getTopics`, and it is only standing in for "any
 * cached GET" — the subject here is the cache, not the topics. It used to be `getUsers`, until
 * #864 gave that one `skipCache: true` so the admin console always shows live rows. That is the
 * right call for the console and it quietly emptied three of these four tests: with no caching in
 * the way, "the second call is served from the cache" and "the cache is dropped when somebody
 * else signs in" both pass without the cache doing anything at all. Any plain cached GET restores
 * the question. If `getTopics` ever gains `skipCache`, move these again rather than deleting them.
 */

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

let fetchMock;

beforeEach(() => {
  resetApiCache();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the API cache and who it belongs to', () => {
  it('never serves identity from the cache', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ loggedIn: true, user: { email: 'ada@test.local' } }))
      .mockResolvedValueOnce(jsonResponse({ loggedIn: true, user: { email: 'grace@test.local' } }));

    const first = await authMe();
    const second = await authMe();

    expect(first.user.email).toBe('ada@test.local');
    // Without this, the second call came back as Ada for five minutes.
    expect(second.user.email).toBe('grace@test.local');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('drops the previous account’s cached answers when somebody else signs in', async () => {
    fetchMock.mockResolvedValue(jsonResponse([{ id: '1', name: 'Ada’s topic' }]));
    await getTopics();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Same url, still inside the five-minute window: this is the cache doing its job.
    await getTopics();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValue(jsonResponse({ success: true }));
    await authLogin('grace@test.local', 'secret', 'student');

    fetchMock.mockResolvedValue(jsonResponse([{ id: '2', name: 'Grace’s topic' }]));
    const after = await getTopics();
    expect(after[0].name).toBe('Grace’s topic');
  });

  it('throws away an answer that was in flight when the account changed', async () => {
    // The request begins as Ada and resolves after Grace has signed in.
    let release;
    const slow = new Promise((resolve) => { release = resolve; });
    fetchMock.mockImplementationOnce(async () => {
      await slow;
      return jsonResponse([{ id: '1', name: 'Ada’s topic' }]);
    });

    const inFlight = getTopics();
    fetchMock.mockResolvedValue(jsonResponse({ success: true }));
    await authLogin('grace@test.local', 'secret', 'student');
    release();
    await inFlight;

    // Grace must not be handed Ada's list, from the cache or from the in-flight map.
    fetchMock.mockResolvedValue(jsonResponse([{ id: '2', name: 'Grace’s topic' }]));
    const after = await getTopics();
    expect(after[0].name).toBe('Grace’s topic');
  });

  it('empties the cache on logout, even when the server says no', async () => {
    fetchMock.mockResolvedValue(jsonResponse([{ id: '1', name: 'Ada’s topic' }]));
    await getTopics();

    fetchMock.mockResolvedValue(jsonResponse({ message: 'nope' }, 500));
    await authLogout().catch(() => undefined);

    fetchMock.mockResolvedValue(jsonResponse([{ id: '2', name: 'Grace’s topic' }]));
    expect((await getTopics())[0].name).toBe('Grace’s topic');
  });
});
