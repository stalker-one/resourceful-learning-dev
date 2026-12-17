/** @vitest-environment jsdom */
/**
 * Whether to nudge somebody about verifying their email (#814).
 *
 * The distinction worth protecting: "skip for now" is this session, "do not ask me again" is for
 * good. A prompt that comes back after being told not to is how people learn to dismiss prompts
 * without reading them.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetVerifyPrompt, shouldAskToVerify, skipVerifyPrompt } from '../verifyPrompt';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('the verify-email nudge', () => {
  it('asks by default', () => {
    expect(shouldAskToVerify()).toBe(true);
  });

  it('stops for the session after "skip for now", and asks again in a new one', () => {
    skipVerifyPrompt('session');
    expect(shouldAskToVerify()).toBe(false);

    // A new tab or a new day is a new session; a reload is not an answer.
    sessionStorage.clear();
    expect(shouldAskToVerify()).toBe(true);
  });

  it('stops for good after "do not ask me again", across sessions', () => {
    skipVerifyPrompt('forever');
    sessionStorage.clear();

    expect(shouldAskToVerify()).toBe(false);
  });

  it('asks once when storage cannot be read, rather than never', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    // A private window with site data blocked cannot tell us they said no. Asking once is the
    // safer error than silently never asking.
    expect(shouldAskToVerify()).toBe(true);
  });

  it('survives storage that cannot be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    // A prompt is never worth taking the page down for.
    expect(() => skipVerifyPrompt('forever')).not.toThrow();
  });

  it('can be reset, for the account screen', () => {
    skipVerifyPrompt('forever');
    resetVerifyPrompt();
    expect(shouldAskToVerify()).toBe(true);
  });
});
