import { FAMILY_SLOTS } from './types';

export type ParentCheckoutPlan = 'family-access' | 'full-access' | 'one-subject';

export type BillingInterval = 'monthly' | 'yearly';

/**
 * The order the cards are drawn in, cheapest first — the same three the pricing page sells, so a
 * parent who read that page and then signed in sees the same choice rather than a shorter one.
 */
export const PARENT_PLAN_ORDER: ParentCheckoutPlan[] = ['one-subject', 'full-access', 'family-access'];

/** The plan the page suggests when nothing else is chosen. */
export const RECOMMENDED_PLAN: ParentCheckoutPlan = 'family-access';

export const PARENT_CHECKOUT_PLANS: Record<
  ParentCheckoutPlan,
  {
    id: ParentCheckoutPlan;
    name: string;
    tagline: string;
    monthly: number;
    yearly: number;
    childSlots: number;
    features: string[];
    /** One Subject is bought for a subject, so the card has to ask which (#523). */
    needsSubject?: boolean;
  }
> = {
  'one-subject': {
    id: 'one-subject',
    name: 'One Subject',
    tagline: 'Choose Maths or Science',
    monthly: 6.99,
    yearly: 69.99,
    childSlots: 1,
    needsSubject: true,
    features: [
      'All lessons and topics for one subject',
      'Quizzes, worksheets and practice',
      'Track progress for your child',
      'Cancel anytime',
    ],
  },
  'family-access': {
    id: 'family-access',
    name: 'Family Access',
    tagline: 'Best for families with more than one child',
    monthly: 15.99,
    yearly: 159.99,
    childSlots: 3,
    features: [
      'Full access to Skills Quest for every child',
      'All subjects and year groups',
      'Up to 3 child profiles on one account',
      'Track progress for the whole family',
      'Cancel anytime',
    ],
  },
  'full-access': {
    id: 'full-access',
    name: 'Full Access',
    tagline: 'One learner — Maths and Science',
    monthly: 10.99,
    yearly: 109.99,
    childSlots: 1,
    features: [
      'Full access to Skills Quest',
      'Maths (Reception – Year 11) and Science',
      'Track progress for your child',
      'Cancel anytime',
    ],
  },
};

export function yearlySavingsPct(monthly: number, yearly: number): number {
  const fullYear = monthly * 12;
  if (fullYear <= 0) return 0;
  return Math.round(((fullYear - yearly) / fullYear) * 100);
}

export function monthlyEquivalent(yearly: number): string {
  return (yearly / 12).toFixed(2);
}

export function formatGbp(amount: number): string {
  return `£${amount.toFixed(2)}`;
}

/** Family Access is the only plan that covers more than one child. */
export function childSlotsForPlan(plan: string | null | undefined): number {
  return plan === 'family-access' ? FAMILY_SLOTS : 1;
}
