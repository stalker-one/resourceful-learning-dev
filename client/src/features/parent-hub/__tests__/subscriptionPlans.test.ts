import { describe, expect, it } from 'vitest';
import { childSlotsForPlan, monthlyEquivalent, yearlySavingsPct } from '../subscriptionPlans';

describe('parent subscription plans', () => {
  it('computes yearly savings', () => {
    expect(yearlySavingsPct(15.99, 159.99)).toBe(17);
  });

  it('formats monthly equivalent', () => {
    expect(monthlyEquivalent(159.99)).toBe('13.33');
  });

  it('gives the £10.99 plan one child and Family Access three', () => {
    expect(childSlotsForPlan('full-access')).toBe(1);
    expect(childSlotsForPlan('one-subject')).toBe(1);
    expect(childSlotsForPlan(null)).toBe(1);
    expect(childSlotsForPlan('family-access')).toBe(3);
  });
});
