/**
 * Signing in and signing up inside the game (#1169).
 *
 * The game's own server (ours) shows its own login and sign-up screens and calls these with its
 * game API key. They answer exactly like the code swap: a student token and profile. RL's account
 * rules still apply: the same lockout and one error for an unknown email or a wrong password, the
 * same password and username rules, and the welcome email. A learner under 13 needs a parent or
 * guardian's email; RL records it and tells the parent straight away.
 */

import { z } from 'zod';
import { hashPassword, needsRehash, verifyPassword } from '../../core/auth/index.js';
import { clearFailures, lockState, recordFailure } from '../../core/auth/lockout.js';
import { passwordProblem } from '../../core/auth/passwordPolicy.js';
import type { Cache } from '../../core/cache/index.js';
import { AppError } from '../../core/errors/index.js';
import { assertDisplayName, displayNameKey, displayNameTaken, ensureStudentIdentity } from '../../core/identity/index.js';
import { logger } from '../../core/logger/index.js';
import type { Mailer } from '../../core/mailer/index.js';
import { renderEmail } from '../../core/mailer/template.js';
import { sendWelcomeEmail } from '../../core/mailer/welcome.js';
import User from '../../legacy/models/User.js';

/** Under this age a parent or guardian's email is required (UK GDPR age of digital consent). */
export const PARENT_REQUIRED_UNDER = 13;

const email = z.string().trim().toLowerCase().email().max(254);

export const loginBody = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const signupBody = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(80),
    email,
    password: z.string().min(1, 'Choose a password').max(200),
    age: z.coerce.number().int().min(4, 'Enter a real age').max(120, 'Enter a real age'),
    /** Public username; one is made from the name when it is left out. */
    username: z.string().trim().max(20).optional(),
    parentEmail: email.optional().or(z.literal('').transform(() => undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.age < PARENT_REQUIRED_UNDER) {
      if (!data.parentEmail) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parentEmail'],
          message: `Players under ${PARENT_REQUIRED_UNDER} need a parent or guardian's email.`,
        });
      } else if (data.parentEmail === data.email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parentEmail'],
          message: "The parent's email must be different from the player's.",
        });
      }
    }
    const problem = passwordProblem(data.password, { email: data.email, name: data.name, displayName: data.username });
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['password'], message: problem });
  });

type StudentRecord = {
  _id: { toString(): string };
  email: string;
  name?: string;
  role?: string;
  password_hash: string;
  displayName?: string;
};

const badCredentials = () => new AppError('INVALID_CREDENTIALS', 401, 'Email or password is incorrect');

/** The student's id when the email and password are right, as RL's own sign-in decides it. */
export async function signInStudent(cache: Cache, body: z.infer<typeof loginBody>): Promise<string> {
  // Before bcrypt, answered like a wrong password: a locked account must not reveal it exists.
  if ((await lockState(cache, body.email)).locked) throw badCredentials();
  const user = (await User.findOne({ email: body.email })) as unknown as StudentRecord | null;
  const ok = user ? await verifyPassword(body.password, user.password_hash) : await verifyPassword(body.password, '');
  if (!user || !ok) {
    await recordFailure(cache, body.email);
    throw badCredentials();
  }
  await clearFailures(cache, body.email);
  if (user.role && user.role !== 'student') {
    throw new AppError('GAME_STUDENTS_ONLY', 403, 'Only student accounts can play. Parents and teachers sign in on the website.');
  }
  await ensureStudentIdentity(user as never);
  if (needsRehash(user.password_hash)) {
    User.updateOne({ _id: user._id }, { $set: { password_hash: await hashPassword(body.password) } }).catch((error: unknown) =>
      logger.warn({ reason: String(error) }, 'password rehash failed'),
    );
  }
  return user._id.toString();
}

function parentNotice(child: { name: string; email: string }, gameName: string, site: string) {
  const first = child.name.split(/\s+/)[0] || 'Your child';
  return renderEmail({
    baseUrl: site,
    heading: 'Your child has a Resourceful Learning account',
    greeting: 'Hello,',
    preheader: `${first} signed up through ${gameName}.`,
    paragraphs: [
      `${first} has created a Resourceful Learning student account through ${gameName}, using the email ${child.email}, and gave your email as their parent or guardian.`,
      'Resourceful Learning helps students learn with lessons, quizzes and games. Their progress and XP are kept on their account, and their real name and email are never shown to other players.',
      'If you did not agree to this, or want the account removed, email support@resourcefullearning.co.uk and we will delete it.',
    ],
    action: { label: 'Visit Resourceful Learning', url: site },
  });
}

/** Create the student, send the welcome email and, for an under-13, tell the parent. */
export async function signUpStudent(
  mailer: Mailer,
  site: string,
  gameName: string,
  body: z.infer<typeof signupBody>,
): Promise<string> {
  if (await User.findOne({ email: body.email }).select('_id').lean()) {
    throw new AppError('EMAIL_IN_USE', 409, 'That email is already registered. Sign in instead.');
  }
  let displayName: string | undefined;
  if (body.username) {
    try {
      displayName = assertDisplayName(body.username);
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : 'DISPLAY_NAME_INVALID';
      throw new AppError(code, 400, err instanceof Error ? err.message : 'Invalid username.');
    }
    if (await displayNameTaken(displayName)) throw new AppError('DISPLAY_NAME_IN_USE', 409, 'That username is already taken.');
  }
  const underAge = body.age < PARENT_REQUIRED_UNDER;
  const created = await User.create({
    email: body.email,
    password_hash: await hashPassword(body.password),
    name: body.name,
    role: 'student',
    signupSource: 'game',
    signupAge: body.age,
    parentEmail: underAge ? body.parentEmail ?? '' : '',
    ...(displayName ? { displayName, displayNameKey: displayNameKey(displayName) } : {}),
  });
  try {
    await ensureStudentIdentity(created as never);
  } catch (err) {
    await User.deleteOne({ _id: created._id });
    throw err;
  }
  const id = created._id.toString();
  void sendWelcomeEmail(mailer, { email: body.email, name: body.name }, site);
  if (underAge && body.parentEmail) {
    const notice = parentNotice({ name: body.name, email: body.email }, gameName, site);
    void mailer
      .send({ to: body.parentEmail, subject: 'Your child has a Resourceful Learning account', text: notice.text, html: notice.html })
      .then((sent) => (sent ? User.updateOne({ _id: created._id }, { $set: { parentNotifiedAt: new Date() } }) : null))
      .catch((error: unknown) => logger.warn({ reason: String(error) }, 'parent notice failed'));
  }
  return id;
}
