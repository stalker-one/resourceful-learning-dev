import { IoLockClosedOutline, IoGiftOutline, IoStar, IoRibbon, IoColorPalette, IoSchool, IoTicket } from 'react-icons/io5';
import { REWARD_TYPE_LABELS } from '../catalogue';
import type { RewardType, RewardView } from '../types';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import styles from './RewardsCentre.module.css';

const ART: Record<RewardType, typeof IoGiftOutline> = {
  digital: IoRibbon,
  profile_item: IoStar,
  profile_theme: IoColorPalette,
  tuition_discount: IoTicket,
  free_session: IoSchool,
  free_prize: IoGiftOutline,
  gift_card: IoGiftOutline,
};

export function RewardCard({ reward, onClaim }: { reward: RewardView; onClaim: (reward: RewardView) => void }) {
  const locked = reward.status === 'locked' || reward.status === 'disabled';
  const Icon = locked ? IoLockClosedOutline : ART[reward.type];
  const pill = reward.status === 'claimed'
    ? 'claimed'
    : reward.status === 'unlocked'
      ? 'unlocked'
      : locked
        ? 'locked'
        : 'progress';
  const pillLabel = reward.status === 'claimed'
    ? 'Completed'
    : reward.status === 'unlocked'
      ? 'Unlocked'
      : locked
        ? 'Locked'
        : 'In progress';

  return (
    <article className={styles.card}>
      <div className={styles.cardTop}>
        <span className={`${styles.pill} ${styles.type}`}>{REWARD_TYPE_LABELS[reward.type]}</span>
        <span className={`${styles.pill} ${styles[pill]}`}>{pillLabel}</span>
      </div>
      <div className={`${styles.art} ${styles[reward.type]}`} aria-hidden="true">
        <Icon />
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>{reward.title}</h3>
        <p className={styles.desc}>{reward.description}</p>
        <ProgressBar value={reward.percent} size="sm" label={`Progress to ${reward.title}`} />
        <div className={styles.meta}>
          <span>{reward.requiredXp.toLocaleString()} XP</span>
          <span>
            {reward.status === 'claimed'
              ? 'Completed'
              : locked || reward.remainingXp > 0
                ? `${reward.remainingXp.toLocaleString()} XP to go`
                : 'Ready to claim'}
          </span>
        </div>
        {reward.status === 'unlocked' && (
          <button type="button" onClick={() => onClaim(reward)} className={styles.claim}>
            Claim
          </button>
        )}
      </div>
    </article>
  );
}
