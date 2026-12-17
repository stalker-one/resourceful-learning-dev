import { describe, expect, it } from 'vitest';
import { INSIDER_PLAN, insiderEmails, isInsiderEmail } from './insiderAccess.js';

/**
 * The £1 plan unlocks everything, so who may buy it is a security question rather than a
 * presentation one (#696). These cover the two ways to get it wrong: opening the plan to
 * everybody when the variable is missing, and failing to match an address somebody typed.
 */
describe('who may buy the insider plan', () => {
  it('is nobody when the variable is unset or empty', () => {
    // A missing variable must fail closed. The alternative is a £1 full-access plan for every
    // customer on any deploy where the env was not copied across.
    expect(insiderEmails({})).toEqual(new Set());
    expect(isInsiderEmail('anyone@example.com', {})).toBe(false);
    expect(isInsiderEmail('anyone@example.com', { INSIDER_ACCESS_EMAILS: '' })).toBe(false);
    expect(isInsiderEmail('anyone@example.com', { INSIDER_ACCESS_EMAILS: '   ,  ,' })).toBe(false);
  });

  it('matches however the address was typed, and nothing else', () => {
    const env = { INSIDER_ACCESS_EMAILS: ' One@Example.com , two@example.com ' };

    expect(isInsiderEmail('one@example.com', env)).toBe(true);
    // Signing in is case-insensitive, so the list has to be too.
    expect(isInsiderEmail('ONE@EXAMPLE.COM', env)).toBe(true);
    expect(isInsiderEmail('  two@example.com  ', env)).toBe(true);

    expect(isInsiderEmail('three@example.com', env)).toBe(false);
    // Not a prefix or substring match: a near-miss address is a different person.
    expect(isInsiderEmail('one@example.com.evil.test', env)).toBe(false);
    expect(isInsiderEmail('xone@example.com', env)).toBe(false);
  });

  it('is unbothered by an address that is missing or not a string', () => {
    const env = { INSIDER_ACCESS_EMAILS: 'one@example.com' };
    for (const value of [undefined, null, '', 0, false, {}, []]) {
      expect(isInsiderEmail(value as unknown as string, env)).toBe(false);
    }
  });

  it('names the plan in one place, so the server and the pricing page cannot drift', () => {
    expect(INSIDER_PLAN).toBe('insider');
  });
});
