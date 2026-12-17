/**
 * What we refuse to accept as a password (#631).
 *
 * No composition theatre. A required capital letter and a required digit turn `password` into
 * `Password1`, which is the first guess anybody makes; they annoy every honest user and stop
 * nobody. What actually helps is length and a list of the passwords people really choose.
 *
 * So: ten characters, and a screen against the short list of guesses an attacker makes first —
 * including the ones built out of this site's own name and the user's own email, which is where
 * "pick something memorable" lands when a form refuses `password`.
 */

/** Ten, not eight: long enough to matter, short enough that nobody reaches for a sticky note. */
export const MIN_PASSWORD_LENGTH = 10;

/**
 * The passwords that are guessed first. Compared after stripping everything but letters and
 * digits and lowercasing, so `P@ssword!` and `Password1` both land on `password1`.
 */
const COMMON = new Set([
  '123456', '1234567', '12345678', '123456789', '1234567890', '12345678910',
  'password', 'password1', 'password12', 'password123', 'password1234', 'passw0rd', 'passw0rd1',
  'qwerty', 'qwerty123', 'qwertyuiop', 'qwerty12345', 'asdfghjkl', 'zxcvbnm',
  'iloveyou', 'iloveyou1', 'letmein', 'letmein123', 'welcome', 'welcome1', 'welcome123',
  'monkey', 'dragon', 'football', 'baseball', 'superman', 'batman', 'pokemon', 'minecraft',
  'princess', 'sunshine', 'chocolate', 'liverpool', 'arsenal', 'chelsea', 'manchester',
  'abc123', 'abcd1234', 'abcdefghij', 'a1b2c3d4e5',
  'admin', 'admin123', 'administrator', 'root', 'guest', 'test123', 'testtest',
  'school', 'school123', 'teacher', 'teacher123', 'student', 'student123', 'homework',
  'resourceful', 'resourcefullearning', 'learning', 'learning123',
  'changeme', 'changeit', 'secret', 'secret123', 'trustno1', 'whatever', 'nothing',
]);

function normalise(password: string): string {
  return String(password ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Every spelling of this password worth comparing against the list.
 *
 * Swapping a letter for the symbol that looks like it is the first thing anybody does when a form
 * refuses their password, and an attacker's list already has those spellings. So `P@ssword12` is
 * compared as itself, as `password12` with the symbol put back, and as `passwordi` with the digits
 * read as letters too — one of those three is the entry in the list.
 */
function spellings(password: string): string[] {
  const lower = String(password ?? '').toLowerCase();
  const symbols = lower.replace(/@/g, 'a').replace(/\$/g, 's').replace(/!/g, 'i');
  const letters = symbols
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/7/g, 't');
  return [normalise(lower), normalise(symbols), letters.replace(/[^a-z]/g, '')];
}

/** `ann@school.org` → `ann`. Short local parts are too common as words to be worth refusing. */
function mailboxWord(email: string | undefined): string {
  const local = String(email ?? '').toLowerCase().split('@')[0] ?? '';
  const word = local.replace(/[^a-z0-9]/g, '');
  return word.length >= 4 ? word : '';
}

/** One character over and over, or a straight run up the keyboard's number row or alphabet. */
function isOneNote(value: string): boolean {
  if (value.length < 4) return false;
  if (/^(.)\1+$/.test(value)) return true;
  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '01234567890';
  return alphabet.includes(value) || digits.includes(value) || [...alphabet].reverse().join('').includes(value);
}

export type PasswordContext = { email?: string; name?: string; displayName?: string };

/**
 * The reason this password is refused, or null when it is fine.
 *
 * The messages say what to change and never quote the password back, because an error message is
 * one of the places a password ends up written down — a browser's autofill history, a screenshot
 * in a support ticket, a server log somebody forgot was verbose.
 */
export function passwordProblem(password: string, context: PasswordContext = {}): string | null {
  const raw = String(password ?? '');
  if (raw.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters`;

  const flat = normalise(raw);
  if (!flat) return 'Use some letters or numbers too';
  if (spellings(raw).some((candidate) => COMMON.has(candidate))) {
    return 'That is one of the most commonly used passwords — please pick another';
  }
  if (isOneNote(flat)) return 'That is too easy to guess — mix in something else';

  const mailbox = mailboxWord(context.email);
  if (mailbox && flat.includes(mailbox)) return 'Please do not use your email address in your password';

  // Word by word: "Amelia Khan" should catch `tunnel-amelia`, which the whole name never would.
  for (const label of [context.name, context.displayName]) {
    for (const part of String(label ?? '').split(/[^A-Za-z0-9]+/)) {
      const word = normalise(part);
      if (word.length >= 4 && flat.includes(word)) return 'Please do not use your own name in your password';
    }
  }

  return null;
}
