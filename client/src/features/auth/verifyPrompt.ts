/**
 * Whether to nudge somebody about verifying their email (#814).
 *
 * Two kinds of "not now", because they mean different things:
 *
 * - **Skip for now** is per session. A reload is not an answer, and somebody who dismissed it on
 *   Monday may well want it on Friday.
 * - **Do not ask me again** is per browser, for good. A prompt that comes back after being told
 *   not to is how people learn to dismiss prompts without reading them.
 *
 * Both live in the browser rather than on the account on purpose: this is a preference about
 * being interrupted, not a fact about the user, and it is not worth a write to the database or a
 * migration. The cost is that it resets on a new device, which is the right way round — somebody
 * on a new machine seeing the nudge once is a smaller harm than never seeing it at all.
 *
 * Every read and write is wrapped: storage throws in a private window with site data blocked, and
 * a prompt is never worth taking a page down for.
 */

const FOREVER_KEY = 'rl.verifyPrompt.never';
const SESSION_KEY = 'rl.verifyPrompt.skipped';

export type SkipScope = 'session' | 'forever';

export function skipVerifyPrompt(scope: SkipScope): void {
  try {
    if (scope === 'forever') window.localStorage.setItem(FOREVER_KEY, '1');
    else window.sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Nothing to do: the prompt simply asks again next time.
  }
}

/** True when the nudge should be shown to an unverified account. */
export function shouldAskToVerify(): boolean {
  try {
    if (window.localStorage.getItem(FOREVER_KEY) === '1') return false;
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') return false;
  } catch {
    // Storage is unreadable, so we cannot know they said no. Asking once is the safer error.
    return true;
  }
  return true;
}

/** Tests and the account screen: forget both answers. */
export function resetVerifyPrompt(): void {
  try {
    window.localStorage.removeItem(FOREVER_KEY);
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignored for the same reason as above.
  }
}
