/**
 * Who is asking the Learning Assistant (#1254), and how many model replies they have left today.
 *
 * The assistant is open to signed-out visitors, so nothing here refuses a request. A signed-in
 * visitor is recognised from the unified session (`rl_access`) or, when that short-lived cookie
 * has lapsed between refreshes, from the learner pages' `student_token`; both are set at sign-in.
 * Their real id and role go to the engine (cost ledger, wording for a teacher or parent) and onto
 * any "Request this topic" they send.
 *
 * Model replies cost money and the chat is public, so each visitor has a daily allowance. Past
 * it, the assistant still answers from the site's own search: it never stops finding things.
 */

import jwt from 'jsonwebtoken';
import { isValidObjectId } from 'mongoose';
import type { AuthContext } from '../../core/auth/index.js';
import type { Cache } from '../../core/cache/index.js';
import type { EngineRole, EngineUserContext } from '../../core/engineGateway/index.js';
import { engineRole, engineUserFor } from '../../core/engineGateway/requestUser.js';
import type { Request, Response } from '../../core/http.js';

/** Model replies a day: a signed-in account, and one network address with nobody signed in. */
export const MODEL_REPLIES_PER_DAY = { signedIn: 150, guest: 40 } as const;

const ROLES: EngineRole[] = ['platform_admin', 'school_admin', 'teacher', 'parent', 'student'];

export type Visitor = {
  /** The engine's view of them; `guest` for nobody signed in. */
  user: EngineUserContext;
  signedIn: boolean;
  /** A Mongo id to store on a topic request, or null. */
  accountId: string | null;
  /** Counts their model replies: the account, or the address for a guest. */
  allowanceKey: string;
};

const GUEST = (ip: string): Visitor => ({
  user: { userId: 'guest', role: 'student', schoolId: 'default' },
  signedIn: false,
  accountId: null,
  allowanceKey: `ip:${ip}`,
});

/** The legacy learner cookie, verified; never throws. */
function legacyStudent(req: Request, jwtSecret: string): { id: string; email?: string } | null {
  const token = req.cookies?.student_token as unknown;
  if (typeof token !== 'string' || !token || !jwtSecret) return null;
  try {
    const decoded = jwt.verify(token, jwtSecret) as { id?: unknown; email?: unknown };
    return typeof decoded.id === 'string' && decoded.id ? { id: decoded.id, email: String(decoded.email ?? '') } : null;
  } catch {
    return null;
  }
}

export async function visitorOf(req: Request, res: Response, jwtSecret: string): Promise<Visitor> {
  const ip = String(req.ip || 'unknown');
  const auth = res.locals.auth as AuthContext | undefined;
  if (auth?.userId) {
    const role = ROLES.includes(auth.role as EngineRole) ? (auth.role as EngineRole) : engineRole(auth.role);
    return {
      user: { userId: auth.userId, role, schoolId: auth.schoolId || 'default' },
      signedIn: true,
      accountId: isValidObjectId(auth.userId) ? auth.userId : null,
      allowanceKey: `user:${auth.userId}`,
    };
  }
  const student = legacyStudent(req, jwtSecret);
  if (!student) return GUEST(ip);
  req.student = student;
  const user = await engineUserFor(req).catch(() => undefined);
  if (!user) return GUEST(ip);
  return {
    user,
    signedIn: true,
    accountId: isValidObjectId(user.userId) ? user.userId : null,
    allowanceKey: `user:${user.userId}`,
  };
}

/** UTC day, so the allowance resets at the same moment for everyone. */
function today(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Counts one turn against the visitor's allowance and says whether the model may answer it.
 * A cache outage counts as 0 (see `Cache.incr`), so it never takes the model away.
 */
export async function mayUseModel(cache: Cache, visitor: Visitor, now = new Date()): Promise<boolean> {
  const limit = visitor.signedIn ? MODEL_REPLIES_PER_DAY.signedIn : MODEL_REPLIES_PER_DAY.guest;
  const used = await cache.incr(`assistant:model:${today(now)}:${visitor.allowanceKey}`, 26 * 60 * 60);
  return used <= limit;
}
