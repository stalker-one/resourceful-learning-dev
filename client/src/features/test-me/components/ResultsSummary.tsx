import type { CSSProperties } from 'react';
import { IoFlashOutline, IoFlameOutline, IoTimeOutline } from 'react-icons/io5';
import { Card } from '../../../ui/Card/Card';
import { Stat } from '../../../ui/Stat/Stat';
import { cx } from '../../../ui/cx';
import type { TestResults } from '../types';
import styles from './TestMe.module.css';

function praise(score: number, total: number): string {
  const share = total === 0 ? 0 : score / total;
  if (share === 1) return 'Full marks. Nothing to revise here today.';
  if (share >= 0.8) return 'Strong. One more pass and this is locked in.';
  if (share >= 0.5) return 'Getting there — the misses below are the ones to work on.';
  return 'Worth a proper look. Start with the explanations below.';
}

/** Score, time, XP and streak — the shape of a finished test at a glance. */
export function ResultsSummary({ results }: { results: TestResults }) {
  const share = results.total === 0 ? 0 : results.score / results.total;
  const tone = share >= 0.8 ? 'success' : share >= 0.5 ? 'warn' : 'danger';
  const ringStyle = { '--score': `${Math.round(share * 100)}%` } as CSSProperties;
  const minutes = Math.floor(results.timeSeconds / 60);
  const rest = results.timeSeconds % 60;

  return (
    <Card className={styles.summary} padding="lg">
      <div className={cx(styles.ring, styles[`ring_${tone}`])} style={ringStyle}>
        <div className={styles.ringInner}>
          <strong>{`${results.score}/${results.total}`}</strong>
          <span>correct</span>
        </div>
      </div>
      <div className={styles.summaryBody}>
        <h2 className={styles.summaryTitle}>{praise(results.score, results.total)}</h2>
        <div className={styles.stats}>
          <Stat
            value={`+${results.xpEarned}`}
            unit="XP"
            label="Earned"
            tone="brand"
            icon={<IoFlashOutline />}
          />
          <Stat
            value={results.streak}
            label="In a row"
            tone="warn"
            icon={<IoFlameOutline />}
          />
          <Stat
            value={minutes > 0 ? `${minutes}m ${rest}s` : `${rest}s`}
            label="Taken"
            tone="neutral"
            icon={<IoTimeOutline />}
          />
        </div>
      </div>
    </Card>
  );
}
