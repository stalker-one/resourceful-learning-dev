import type { SessionRole } from './session';
import { studentYearLandingPath } from '../../utils/learnerCurriculum';

/** Student-only gamification: XP, levels, streaks, trophies, rewards, leaderboards. */
export function isStudentRole(role?: string | null): boolean {
  return role === 'student';
}

/**
 * Account-menu learner boards (profile, rewards, competing leaderboard).
 * Platform admins keep those links in the menu (#812); parents/teachers stay on their hubs.
 */
export function canAccessLearnerBoards(role?: string | null): boolean {
  return role === 'student' || role === 'platform_admin' || role === 'admin';
}

/** Home page after sign-in when there is no safe `?next=`. */
export function hubPathFor(role?: SessionRole | string | null): string {
  switch (role) {
    case 'parent':
      return '/parent';
    case 'teacher':
      return '/teacher';
    case 'school_admin':
      return '/school';
    case 'student':
      return studentYearLandingPath();
    case 'admin':
    case 'platform_admin':
      return '/admin/dashboard';
    default:
      return '/';
  }
}

/** First account-menu destination: student profile, otherwise the role hub. */
export function accountHomeFor(role?: SessionRole | string | null): string {
  if (isStudentRole(role) || !role) return '/profile';
  return hubPathFor(role);
}
