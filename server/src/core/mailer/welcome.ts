/**
 * The welcome email every new member receives when they register (#1084).
 *
 * The wording belongs to the business: change it here and the HTML and plain text both follow,
 * because `renderEmail` builds them from the same content.
 */

import type { Mail, Mailer } from './index.js';
import { renderEmail } from './template.js';
import { logger } from '../logger/index.js';
import { defaultTrialDays } from '../../modules/billing/trial.js';

const SUPPORT_ADDRESS = 'support@resourcefullearning.co.uk';

/**
 * The first name, or null when the name field does not hold one.
 *
 * Anybody can type anything into a sign-up form, including somebody else's email address, so this
 * mail can reach a person who never registered. Only a plain name goes in: a URL or a sentence in
 * the name field must not become words we appear to have sent them.
 */
export function firstNameOf(name: unknown): string | null {
  const first = String(name ?? '').trim().split(/\s+/)[0] ?? '';
  if (!/^\p{L}[\p{L}\p{M}'’-]{0,39}$/u.test(first)) return null;
  const [initial = '', ...rest] = Array.from(first);
  return initial.toLocaleUpperCase('en-GB') + rest.join('');
}

export function welcomeEmail(user: { email: string; name?: string | null }, baseUrl: string): Mail {
  const origin = baseUrl.replace(/\/+$/, '');
  const firstName = firstNameOf(user.name);
  const days = defaultTrialDays();
  const body = renderEmail({
    baseUrl: origin,
    heading: 'Welcome to Resourceful Learning',
    greeting: `Hi ${firstName ?? 'there'},`,
    preheader: `Activate your ${days}-day free trial and find resources for the topic you’re working on.`,
    paragraphs: [
      `Welcome to Resourceful Learning! We’re glad you’ve joined us. Activate your ${days}-day free trial to explore the platform and see how it can support learning at home or in the classroom.`,
      'Whether you’re home educating, helping your child after school or planning your next lesson, you can find resources for the topic you’re working on and see what to cover next.',
      {
        lead: 'Follow a clear learning path.',
        text: 'Explore topics in teaching order from Reception to GCSE, with resources aligned to the National Curriculum in England.',
      },
      {
        lead: 'Save time planning lessons.',
        text: 'Browse over 1,400 PowerPoint presentations and worksheets, including printable activities for practice away from the screen.',
      },
      {
        lead: 'Create practice for any topic.',
        text: 'Use the worksheet and quiz generators to put together extra practice or a quick recap.',
      },
      {
        lead: 'Make tricky topics easier to remember.',
        text: 'Try our ready-made flashcards or create your own set.',
      },
      {
        lead: 'Prepare for GCSEs.',
        text: 'Break topics into manageable sections, revisit them with our revision tools and practise with past papers.',
      },
      {
        lead: 'Coming soon: spelling games!',
        text: 'Spot and correct misspellings in Buzz Off or pick the correct spelling in Spell Trap. Learners can earn trophies as they play.',
      },
      'To get started, choose a year group or key stage and pick one topic you’re working on this week. Try a lesson, print a worksheet or finish with a quick quiz to see what’s clicked.',
      {
        lead: 'Keep your early membership price.',
        text: 'If you become a paid member at our early rate, you’ll keep that price even as we add more tools and games and prices rise for new members.',
      },
    ],
    action: { label: `Start your ${days}-day free trial`, url: `${origin}/pricing?plan=full-access` },
    afterAction: [
      {
        text: 'If you’d like help finding the right starting point, we’d love to hear from you.',
        link: { label: 'Email the Resourceful Learning team', url: `mailto:${SUPPORT_ADDRESS}` },
      },
    ],
    signoff: ['Happy learning,', 'The Resourceful Learning Team'],
  });

  return {
    to: user.email,
    subject: 'Welcome to Resourceful Learning',
    text: body.text,
    html: body.html,
  };
}

/**
 * Send it without holding up the sign-up. Never throws: a mail server having a bad minute must not
 * cost somebody their new account, and the mailer has already logged why a send failed.
 */
export async function sendWelcomeEmail(
  mailer: Mailer,
  user: { email: string; name?: string | null },
  baseUrl: string,
): Promise<boolean> {
  try {
    return await mailer.send(welcomeEmail(user, baseUrl));
  } catch (err) {
    logger.error(
      { reason: err instanceof Error ? err.message : String(err) },
      'welcome email could not be built',
    );
    return false;
  }
}
