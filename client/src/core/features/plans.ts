/**
 * The plan vocabulary, as the pricing page writes it.
 *
 * The server gates tools by plan id (`core/features/catalogue.ts`) and publishes the ids that
 * unlock each one on `/api/features`. An id is not something to show a learner, so this is the
 * one place that turns `full-access` into "Full Access" — and the one place to change when a plan
 * is renamed on the pricing page.
 */
export const PLAN_LABELS: Record<string, string> = {
  'one-subject': 'One Subject',
  'full-access': 'Full Access',
  'family-access': 'Family Access',
  insider: 'Insider',
  'teacher-individual': 'Teacher',
  'school-pro-teacher': 'School',
};

/** A plan's name for a learner, falling back to the id so a new plan still reads as something. */
export function planLabel(plan: string): string {
  return PLAN_LABELS[plan] ?? plan;
}

/**
 * The plans that unlock something, as one phrase: "Full Access", "Full Access or Family Access".
 *
 * Empty for a tool nothing gates, so the caller can tell "no plan needed" from "needs a plan".
 */
export function unlockedByLabel(plans: string[]): string {
  const names = plans.map(planLabel);
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}
