import { describe, expect, it } from 'vitest';
import {
  generateTemporaryPassword,
  isValidOptionalEmail,
  isValidUsername,
  lastSignInLabel,
  suggestUsername,
} from '../account';

describe('child account helpers', () => {
  it('suggests a username from a display name', () => {
    expect(suggestUsername('Hasnain Khan')).toBe('hasnain.khan');
    expect(suggestUsername('  Mia  ')).toBe('mia');
  });

  it('validates username and optional email', () => {
    expect(isValidUsername('leo.khan')).toBe(true);
    expect(isValidUsername('a')).toBe(false);
    expect(isValidOptionalEmail('')).toBe(true);
    expect(isValidOptionalEmail('leo@example.com')).toBe(true);
    expect(isValidOptionalEmail('nope')).toBe(false);
  });

  it('creates a temporary password and labels last sign-in', () => {
    expect(generateTemporaryPassword()).toHaveLength(10);
    const now = new Date('2026-10-15T18:00:00Z');
    expect(lastSignInLabel(null, now)).toBe('Has not signed in yet');
    expect(lastSignInLabel(new Date(now.getTime() - 2 * 86_400_000).toISOString(), now)).toBe(
      'Last signed in: 2 days ago',
    );
  });
});
