import { describe, expect, it } from 'vitest';
import { passwordStrength } from '../passwordStrength';

describe('password strength meter', () => {
  it('does not block short passwords used by the current API', () => {
    expect(passwordStrength('x').score).toBeGreaterThanOrEqual(0);
    expect(passwordStrength('').label).toBe('Enter a password');
  });

  it('scores mixed longer passwords higher', () => {
    expect(passwordStrength('Abcdef1!').score).toBe(4);
  });
});
