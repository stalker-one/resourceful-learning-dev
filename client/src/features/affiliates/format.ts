import type { AffiliateStatus } from './types';

/** The address an affiliate hands out. Built from the current origin so staging links stay there. */
export function affiliateUrl(code: string): string {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return `${origin}/a/${code}`;
}

/** The one date format these screens use: "7 Oct 2026", or nothing at all. */
export function joinedOn(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  parent: 'Parent',
  teacher: 'Teacher',
  school_admin: 'School',
  platform_admin: 'Admin',
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? 'Member';
}

export function rolesSentence(roles: string[]): string {
  const names = roles.map(roleLabel);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export type StatusTone = 'ok' | 'warn' | 'bad' | 'muted';

/** What an application's status is called, and how it should feel. */
export function statusChip(status: AffiliateStatus): { label: string; tone: StatusTone } {
  switch (status) {
    case 'approved':
      return { label: 'Approved', tone: 'ok' };
    case 'pending':
      return { label: 'Awaiting review', tone: 'warn' };
    case 'rejected':
      return { label: 'Not approved', tone: 'bad' };
    case 'suspended':
      return { label: 'Suspended', tone: 'muted' };
    default:
      return { label: status, tone: 'muted' };
  }
}

/** The sentence under the heading, which depends entirely on where they are in the journey. */
export function leadFor(
  status: AffiliateStatus | null,
  eligible: boolean,
  kind: 'school' | 'partner' = 'partner',
): string {
  if (status === 'approved') {
    return kind === 'school'
      ? 'Your school’s link, and everyone who joined through it.'
      : 'Share your link and see everyone who joins through it.';
  }
  if (status === 'pending') {
    return 'Your application is with us. We will let you know as soon as it has been looked at.';
  }
  if (status === 'suspended') {
    return 'Your place in the programme is on hold while we look at something.';
  }
  if (status === 'rejected') {
    return 'We could not approve this application — but you are welcome to send it again with more detail.';
  }
  return eligible
    ? 'Partner with us, share your link, and see the families and schools you bring to Resourceful Learning.'
    : 'How the programme works, and who it is for.';
}

/** The steps, in the order they happen. The same list the admin screen reviews against. */
export const JOIN_STEPS: { title: string; detail: string }[] = [
  {
    title: 'Apply in a minute',
    detail: 'Tell us about you or your organisation. Only the name is required.',
  },
  {
    title: 'We review it',
    detail: 'A person reads every application, looking for a genuine audience of learners, parents or schools.',
  },
  {
    title: 'Share your link',
    detail: 'Once approved, your own link and code appear here. Send it to friends, family, students or your school.',
  },
  {
    title: 'Earn rewards',
    detail: 'Everyone who signs up through your link appears on this page, and you earn commission for every successful sign-up.',
  },
];
