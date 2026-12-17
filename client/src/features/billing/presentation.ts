/**
 * Turning the billing payload into the words on the page (#780).
 *
 * Pure functions, no React, so the wording is testable on its own — which matters more here than
 * in most features: these strings tell somebody what they are about to be charged and when their
 * access stops, and "—" where a date should be is the kind of thing that generates a support
 * ticket rather than a shrug.
 */

import type { BillingDiscount, BillingOverview, Money } from './types';

/** Money as the customer would write it. `null` is genuinely unknown, not zero. */
export function formatMoney(money?: Money | null): string {
  if (!money || money.amount === null || money.amount === undefined) return '—';
  const currency = (money.currency || 'gbp').toUpperCase();
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(money.amount / 100);
  } catch {
    // An unknown currency code must not take the page down over a formatting detail.
    return `${(money.amount / 100).toFixed(2)} ${currency}`;
  }
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "per month" / "per year", or nothing at all for a licence bought once. */
export function intervalSuffix(interval?: BillingOverview['interval']): string {
  if (interval === 'monthly') return '/month';
  if (interval === 'yearly') return '/year';
  return '';
}

export function intervalLabel(interval?: BillingOverview['interval']): string {
  if (interval === 'monthly') return 'Monthly';
  if (interval === 'yearly') return 'Yearly';
  if (interval === 'one-time') return 'One-time';
  return '—';
}

export type StatusTone = 'ok' | 'warn' | 'bad' | 'muted';

/**
 * The status chip.
 *
 * A subscription that is cancelling is still *active* to Stripe, and showing a green "Active" to
 * somebody who pressed Cancel yesterday reads as if we ignored them — so that case gets its own
 * wording and its own colour.
 */
/** True when this overview is an active free trial (#901). */
export function isActiveFreeTrial(view: BillingOverview): boolean {
  return view.trialStatus === 'active' || view.status === 'trialing';
}

/** "30-day free trial" (any length the account was given) / "Free trial". */
export function freeTrialLabel(view: BillingOverview): string {
  const days = view.trialDays;
  if (typeof days === 'number' && days > 0) return `${days}-day free trial`;
  return 'Free trial';
}

export function statusChip(view: BillingOverview): { label: string; tone: StatusTone } {
  if (view.source === 'complimentary') return { label: 'Free membership', tone: 'ok' };
  if (view.source === 'family') return { label: 'Included', tone: 'ok' };
  // Active free trial beats detached/granted wording — never show "Not billed" for a trial (#901).
  if (isActiveFreeTrial(view)) return { label: freeTrialLabel(view), tone: 'ok' };
  // They have access and nothing is wrong with it — there is simply no live billing behind it.
  if (view.source === 'detached') return { label: 'Not billed', tone: 'warn' };
  if (view.source === 'granted') return { label: view.hasPlan ? 'Active' : 'Ended', tone: view.hasPlan ? 'ok' : 'muted' };
  if (!view.hasPlan && view.source === 'none') return { label: 'No plan', tone: 'muted' };

  if (view.cancelAtPeriodEnd) return { label: 'Ending soon', tone: 'warn' };
  switch (view.status) {
    case 'active':
      return { label: 'Active', tone: 'ok' };
    case 'trialing':
      return { label: freeTrialLabel(view), tone: 'ok' };
    case 'past_due':
      return { label: 'Payment failed', tone: 'bad' };
    case 'cancelled':
    case 'canceled':
      return { label: 'Cancelled', tone: 'muted' };
    case 'expired':
      return { label: 'Expired', tone: 'muted' };
    default:
      return { label: view.status || 'Unknown', tone: 'muted' };
  }
}

/** What the date beside the plan actually means, which is not the same in every state. */
export function nextDateLabel(view: BillingOverview): string {
  if (isActiveFreeTrial(view)) return 'Trial ends';
  if (view.source === 'complimentary') return 'Expires';
  if (view.source === 'detached') return 'Next payment';
  if (view.interval === 'one-time') return 'Purchased';
  if (view.cancelAtPeriodEnd || !view.hasPlan) return 'Access until';
  return 'Next payment';
}

export function nextDateValue(view: BillingOverview): string {
  if (isActiveFreeTrial(view)) {
    return formatDate(view.trialEndsAt ?? view.currentPeriodEnd ?? view.endsAt);
  }
  if (view.source === 'complimentary') return 'No expiry';
  // There is no next payment, and inventing a date from a dead subscription would be worse than
  // saying so.
  if (view.source === 'detached') return 'None scheduled';
  if (view.interval === 'one-time') return formatDate(view.startedAt);
  return formatDate(view.currentPeriodEnd ?? view.endsAt);
}

/** What a plan includes, for the "what am I paying for" panel. */
export const PLAN_BENEFITS: Record<string, string[]> = {
  'family-access': [
    'Everything in Full Access, for up to 3 children',
    'Maths and Science across every year group',
    'All of Skill Quest, lessons, topics and quizzes',
    'Past papers and GCSE revision resources',
    'Revision tools and AI-generated quizzes',
    'Progress tracking for each child',
  ],
  'full-access': [
    'Maths and Science across every year group',
    'All of Skill Quest, lessons, topics and quizzes',
    'Past papers and GCSE revision resources',
    'Revision tools and AI-generated quizzes',
    'Progress tracking and achievements',
  ],
  'one-subject': [
    'One subject’s lessons, topics and quizzes',
    'Worksheets for that subject',
    'Progress tracking and achievements',
  ],
  insider: ['Everything in Full Access', 'Team membership at £1 a month'],
  'teacher-individual': ['Teacher Hub and class tools', 'One classroom, up to 30 students', 'Lesson resources and assignable worksheets'],
  'school-pro-teacher': ['Everything in Full Access, for the school', '4 Pro Teacher licences', 'School dashboard, classes and reports'],
};

export function benefitsFor(plan?: string | null): string[] {
  return (plan && PLAN_BENEFITS[plan]) || [];
}

/** "Switch to yearly and save 33%" — the interval offer in one line, or '' when there is none. */
export function intervalOffer(view: BillingOverview): string {
  if (!view.altInterval || !view.altPrice) return '';
  const to = view.altInterval === 'yearly' ? 'yearly' : 'monthly';
  const price = `${formatMoney(view.altPrice)}${intervalSuffix(view.altInterval)}`;
  if (view.altSavingPct && view.altSavingPct > 0) {
    return `Switch to ${to} billing at ${price} and save ${view.altSavingPct}%.`;
  }
  return `Switch to ${to} billing at ${price}.`;
}

/** "100% off Family Access" — the discount in one line. */
export function discountHeadline(discount: BillingDiscount | null, planLabel: string): string {
  if (!discount) return '';
  if (discount.percentOff !== null) return `${discount.percentOff}% off ${planLabel}`;
  if (discount.amountOff !== null) {
    return `${formatMoney({ amount: discount.amountOff, currency: 'gbp' })} off ${planLabel}`;
  }
  return discount.name;
}

export function discountValue(discount: BillingDiscount | null): string {
  if (!discount) return '—';
  if (discount.percentOff !== null) return `${discount.percentOff}%`;
  if (discount.amountOff !== null) return formatMoney({ amount: discount.amountOff, currency: 'gbp' });
  return discount.name;
}

/**
 * Whether the list price is worth showing struck through beside what they pay.
 *
 * Only when the two differ: printing "£15.99 £15.99" is noise, and printing a struck-through
 * price that equals the real one looks like a mistake.
 */
export function showsListPrice(view: BillingOverview): boolean {
  return (
    view.listPrice.amount !== null &&
    view.nextPayment.amount !== null &&
    view.listPrice.amount !== view.nextPayment.amount
  );
}

/** Where "Change plan" goes. Parents have their own picker; everyone else gets the page. */
export function changePlanPath(role?: string | null): string {
  return role === 'parent' ? '/parent/subscription' : '/pricing';
}

/** The sentence under the heading, which depends entirely on what kind of account this is. */
export function leadFor(view: BillingOverview): string {
  // Trial notice from the server already names the length and end date (#901).
  if (isActiveFreeTrial(view) && view.notice) return view.notice;
  if (isActiveFreeTrial(view)) {
    const ends = formatDate(view.trialEndsAt ?? view.currentPeriodEnd ?? view.endsAt);
    return `You are on a ${freeTrialLabel(view).toLowerCase()}. Full access lasts until ${ends}. Nothing is charged during the trial.`;
  }
  if (view.notice) return view.notice;
  if (view.stale) {
    return 'Showing the details we hold. Some figures may be a moment behind.';
  }
  if (view.cancelAtPeriodEnd) {
    return `Your membership is set to end on ${formatDate(view.endsAt)}. You keep full access until then.`;
  }
  if (view.status === 'past_due') {
    return 'Your last payment did not go through. Update your card to keep your access.';
  }
  return 'View your plan, payments and invoices.';
}
