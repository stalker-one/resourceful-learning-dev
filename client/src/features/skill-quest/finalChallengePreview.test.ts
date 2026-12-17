import { describe, expect, it } from 'vitest';
import { canPreviewFinalChallenge, finalChallengeUnlocked } from './finalChallengePreview';

describe('canPreviewFinalChallenge', () => {
  it('allows owner and admin roles', () => {
    expect(canPreviewFinalChallenge({ isOwner: true, role: 'student' })).toBe(true);
    expect(canPreviewFinalChallenge({ role: 'admin' })).toBe(true);
    expect(canPreviewFinalChallenge({ role: 'platform_admin' })).toBe(true);
  });

  it('allows the admin learner email allowlist', () => {
    expect(canPreviewFinalChallenge({
      role: 'student',
      email: 'HaseebSajjadio670@gmail.com',
    })).toBe(true);
  });

  it('refuses ordinary learners', () => {
    expect(canPreviewFinalChallenge(null)).toBe(false);
    expect(canPreviewFinalChallenge({ role: 'student', email: 'learner@example.com' })).toBe(false);
  });
});

describe('finalChallengeUnlocked', () => {
  it('stays locked without a challenge', () => {
    expect(finalChallengeUnlocked({ hasChallenge: false, topicsComplete: true, preview: true })).toBe(false);
  });

  it('unlocks for completed topics or preview', () => {
    expect(finalChallengeUnlocked({ hasChallenge: true, topicsComplete: true, preview: false })).toBe(true);
    expect(finalChallengeUnlocked({ hasChallenge: true, topicsComplete: false, preview: true })).toBe(true);
    expect(finalChallengeUnlocked({ hasChallenge: true, topicsComplete: false, preview: false })).toBe(false);
  });
});
