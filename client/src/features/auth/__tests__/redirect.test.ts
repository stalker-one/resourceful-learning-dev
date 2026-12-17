import { afterEach, describe, expect, it } from 'vitest';
import { saveLearnerCurriculum } from '../../../utils/learnerCurriculum';
import { loginDestination, parseLoginRole, parseSignupMode, withSearch } from '../redirect';

describe('auth redirects and modes', () => {
  afterEach(() => {
    localStorage.clear();
  });
  it('sends admin login to the dashboard', () => {
    expect(loginDestination('admin', '/profile')).toBe('/admin/dashboard');
  });

  it('sends new students to onboarding before their next destination', () => {
    expect(loginDestination('student', '/profile')).toBe('/onboarding?next=%2Fprofile');
    expect(loginDestination('student', '')).toBe('/onboarding');
    saveLearnerCurriculum({ keyStage: 'KS3', yearGroupName: 'Year 8', markOnboardingComplete: true });
    expect(loginDestination('student', '/profile')).toBe('/profile');
    // The login form uses `/` when there is no ?next=. That is the marketing home, not a destination.
    const landing = loginDestination('student', '/');
    expect(landing.startsWith('/skill-quest?')).toBe(true);
    const params = new URL(landing, 'http://localhost').searchParams;
    expect(params.get('year')).toBe('Year 8');
    expect(params.get('grade')).toBeNull();
  });

  it('opens Skill Quest on Year 9 after a student signs in', () => {
    saveLearnerCurriculum({ keyStage: 'KS3', yearGroupName: 'Year 9', markOnboardingComplete: true });
    const landing = loginDestination('student', '/');
    expect(new URL(landing, 'http://localhost').searchParams.get('year')).toBe('Year 9');
    expect(landing.startsWith('/skill-quest?')).toBe(true);
  });

  it('keeps a safe learner next, otherwise lands by role', () => {
    saveLearnerCurriculum({ keyStage: 'KS3', yearGroupName: 'Year 7', markOnboardingComplete: true });
    expect(loginDestination('parent', '')).toBe('/parent');
    expect(loginDestination('parent', '/')).toBe('/parent');
    expect(loginDestination('teacher', '/skill-quest?grade=1')).toBe('/skill-quest?grade=1');
    expect(loginDestination('teacher', 'https://evil.example')).toBe('/teacher');
    expect(loginDestination('teacher', '//evil.example')).toBe('/teacher');
    expect(loginDestination('school_admin', '')).toBe('/school');
  });

  it('never sends a new student to the parent hub from a leftover ?next=', () => {
    expect(loginDestination('student', '/parent')).toBe('/onboarding');
    expect(loginDestination('student', '/parent/subscription')).toBe('/onboarding');
    saveLearnerCurriculum({ keyStage: 'KS3', yearGroupName: 'Year 8', markOnboardingComplete: true });
    const landing = loginDestination('student', '/parent');
    expect(landing.startsWith('/skill-quest?')).toBe(true);
    expect(landing).not.toContain('/parent');
  });

  it('reads role and signup mode from the query string', () => {
    expect(parseLoginRole('admin')).toBe('admin');
    expect(parseLoginRole('teacher')).toBe('teacher');
    expect(parseLoginRole('school_admin')).toBe('school_admin');
    expect(parseLoginRole(null)).toBe('student');
    expect(parseSignupMode('school')).toBe('school');
    expect(parseSignupMode(null)).toBe('individual');
  });

  it('preserves search params when switching login and signup', () => {
    expect(withSearch('/signup', '?next=%2Fpricing')).toBe('/signup?next=%2Fpricing');
    expect(withSearch('/login', '')).toBe('/login');
  });
});
