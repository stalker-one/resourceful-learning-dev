import { IoStar } from 'react-icons/io5';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { levelFromXp } from '../../../core/xp';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import { FeaturedReward } from '../components/FeaturedReward';
import { RewardCard } from '../components/RewardCard';
import { ClaimDialog } from '../components/ClaimDialog';
import { useRewards } from '../hooks/useRewards';
import styles from '../components/RewardsCentre.module.css';

const LEVEL_NAMES = ['Explorer', 'Rising Star', 'Quiz Champion', 'Learning Legend', 'Study Superstar', 'Ultimate Achiever'];

export default function RewardsCentrePage() {
  const vm = useRewards();
  const level = levelFromXp(vm.totalXp);
  const levelLabel = LEVEL_NAMES[Math.min(level.level, LEVEL_NAMES.length) - 1] || 'Explorer';
  const next = [...vm.rewards].sort((a, b) => a.requiredXp - b.requiredXp).find((item) => item.remainingXp > 0);

  return (
    <section className={styles.page}>
      <div className={styles.wrap}>
        <h1 className="sr-only">Your rewards</h1>
        <header className={styles.summary}>
          <div className={styles.avatar} aria-hidden="true">🎓</div>
          <div className={styles.summaryMain}>
            <p className={styles.kicker}>Your XP</p>
            <div className={styles.xpRow}>
              <p className={styles.xp}><span>{vm.totalXp.toLocaleString()}</span> XP</p>
              <p className={styles.levelName}>Level {level.level} · {levelLabel}</p>
            </div>
            <ProgressBar value={level.percent} size="sm" label="XP toward the next level" />
            <p className={styles.next}>
              {next ? `${next.remainingXp.toLocaleString()} XP to next reward` : 'Every reward unlocked'}
            </p>
          </div>
          <div className={styles.badge}>
            <IoStar aria-hidden="true" />
            <strong>Level {level.level}</strong>
            <span>{level.rangeStart.toLocaleString()} XP</span>
          </div>
        </header>

        {vm.error && <p className={styles.error}>{vm.error}</p>}
        {vm.loading ? (
          <AppLoadingScreen variant="section" />
        ) : (
          <>
            {vm.featured && <FeaturedReward reward={vm.featured} onClaim={vm.openClaim} />}

            <h2 className={styles.section}>Available and unlocked</h2>
            <div className={styles.grid}>
              {vm.unlocked.filter((reward) => reward.id !== vm.featured?.id).map((reward) => (
                <RewardCard key={reward.id} reward={reward} onClaim={vm.openClaim} />
              ))}
            </div>

            <h2 className={styles.section}>Locked rewards</h2>
            <div className={styles.grid}>
              {vm.locked.filter((reward) => reward.id !== vm.featured?.id).map((reward) => (
                <RewardCard key={reward.id} reward={reward} onClaim={vm.openClaim} />
              ))}
            </div>

            <h2 className={styles.section}>Redemption history</h2>
            {vm.history.length === 0 ? (
              <p className={styles.empty}>No claims yet. Unlocked rewards appear here after the server issues them.</p>
            ) : (
              <ul className={styles.history}>
                {vm.history.map((item) => (
                  <li key={item.id}>
                    <span>{item.rewardId}</span>
                    <span>{item.code || item.status}</span>
                    <span>{new Date(item.claimedAt).toLocaleString('en-GB')}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {vm.confirming && vm.selected && (
        <ClaimDialog
          reward={vm.selected}
          claim={vm.claimed}
          claiming={vm.claiming}
          notice={vm.claimNotice}
          onConfirm={vm.confirmClaim}
          onClose={vm.closeClaim}
        />
      )}
    </section>
  );
}
