import { describe, expect, it } from 'vitest';
import { complimentaryEmails, isComplimentaryEmail, resolveSubscriptionAccess } from './complimentaryAccess.js';

describe('complimentaryAccess', () => {
  it('includes the Saira tester and env extras', () => {
    const set = complimentaryEmails({ COMPLIMENTARY_ACCESS_EMAILS: 'qa@example.com, Other@Example.com' });
    expect(set.has('saira19786@hotmail.com')).toBe(true);
    expect(set.has('qa@example.com')).toBe(true);
    expect(set.has('other@example.com')).toBe(true);
  });

  it('matches emails case-insensitively', () => {
    expect(isComplimentaryEmail('Saira19786@Hotmail.com')).toBe(true);
    expect(isComplimentaryEmail('nobody@example.com')).toBe(false);
  });

  it('grants family access to complimentary parents', async () => {
    const access = await resolveSubscriptionAccess(
      { email: 'saira19786@hotmail.com', role: 'parent', hasActiveSubscription: false },
      { User: { findById: async () => null } },
    );
    expect(access).toMatchObject({ hasActiveSubscription: true, plan: 'family-access', complimentary: true });
  });

  it('lets children inherit from a complimentary parent', async () => {
    const owner = {
      email: 'saira19786@hotmail.com',
      role: 'parent',
      hasActiveSubscription: false,
    };
    const User = {
      findById: () => ({
        select: () => ({
          lean: async () => owner,
        }),
      }),
    };
    const access = await resolveSubscriptionAccess(
      {
        email: 'child@example.com',
        role: 'student',
        familyOwnerId: 'parent1',
        hasActiveSubscription: false,
      },
      { User },
    );
    expect(access).toMatchObject({
      hasActiveSubscription: true,
      plan: 'family-access',
      complimentary: true,
      inheritedFromFamily: true,
    });
  });
});
