import jwt from 'jsonwebtoken';
import { getAccessTokenSecret, getJwtSecret } from '../config/env.js';
import { verifyAccessToken } from '../../core/auth/tokens.js';
import User from '../models/User.js';

/**
 * A Bearer access token, for the mobile app (#mobile-token-auth) — tried only when there is no
 * `student_token` cookie, so the website's own path through this function is unchanged.
 *
 * Only a `student` role token is accepted: a parent, teacher or admin signed in on the app (there
 * is no such sign-in today — mobile login is student-only — but a token is only as trustworthy as
 * what it is checked for) must not pick up a student's routes just because it is a valid token.
 *
 * `email` comes from the access token's own `email` claim. Every token this codebase mints
 * carries it — `signAccessToken` is always called with `email: user.email` from `publicUser`,
 * both at web login and at mobile login — but the claim's type is optional, so a token missing it
 * is refused outright here rather than setting `req.student.email` to `undefined`: legacy routes
 * reading `req.student.email` have never had to handle that, and guessing is worse than refusing.
 */
function studentFromBearer(req) {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const claims = verifyAccessToken(header.slice(7), getAccessTokenSecret());
  if (!claims || claims.role !== 'student' || !claims.email) return null;
  return { id: claims.sub, email: claims.email };
}

export function studentAuth(req, res, next) {
  const token = req.cookies?.student_token;
  if (!token) {
    const student = studentFromBearer(req);
    if (!student) return res.status(401).json({ message: 'Unauthorized' });
    req.student = student; // { id, email }, same shape as the cookie path below
    return next();
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.student = decoded; // { id, email }
    next();
  } catch (err) {
    res.status(401).json({ message: 'Unauthorized' });
  }
}

/** XP, streaks, trophies and leaderboards belong only to student accounts. */
export async function isStudentAccount(userId) {
  if (!userId) return false;
  const user = await User.findById(userId).select('role').lean();
  return !user?.role || user.role === 'student';
}

export async function requireStudentAccount(req, res, next) {
  try {
    if (!req.student?.id) return res.status(401).json({ message: 'Unauthorized' });
    if (!(await isStudentAccount(req.student.id))) {
      return res.status(403).json({
        code: 'FORBIDDEN',
        message: 'XP, streaks, trophies and leaderboards are for student accounts.',
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}