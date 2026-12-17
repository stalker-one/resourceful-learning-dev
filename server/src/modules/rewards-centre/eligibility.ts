import { AppError } from '../../core/errors/index.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import type { RewardDefinition } from './catalogue.js';

/** Extra rules on top of lifetime XP — the server must enforce these at claim time (#517). */
export async function assertClaimEligibility(studentId: string, reward: RewardDefinition): Promise<void> {
  const rules = reward.eligibility ?? {};
  if (rules.firstTopic) {
    const started = await SkillProgress.countDocuments({
      userId: studentId,
      status: { $ne: 'not_started' },
    });
    if (started < 1) {
      throw new AppError(
        'REWARDS_NOT_ELIGIBLE',
        409,
        'Complete your first Skills Quest topic before claiming this reward.',
      );
    }
  }
  if (rules.perfectQuizzes != null && rules.perfectQuizzes > 0) {
    const champions = await SkillProgress.countDocuments({ userId: studentId, status: 'champion' });
    if (champions < rules.perfectQuizzes) {
      throw new AppError(
        'REWARDS_NOT_ELIGIBLE',
        409,
        `You need ${rules.perfectQuizzes} champion quiz results to claim this reward.`,
      );
    }
  }
  if (rules.minAccountAgeDays != null && rules.minAccountAgeDays > 0) {
    const user = await User.findById(studentId).select('createdAt').lean();
    const created = user?.createdAt ? new Date(user.createdAt).getTime() : 0;
    const ageDays = (Date.now() - created) / (24 * 60 * 60 * 1000);
    if (ageDays < rules.minAccountAgeDays) {
      throw new AppError('REWARDS_NOT_ELIGIBLE', 409, 'Your account is not old enough for this reward yet.');
    }
  }
}
