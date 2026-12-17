import { useState } from 'react';
import {
  IoArrowForward,
  IoBarChartOutline,
  IoCheckmarkCircle,
  IoDocumentTextOutline,
  IoPencilOutline,
  IoRefreshOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { Badge, Button, ButtonLink, Card } from '../../../ui';
import { completeSpin } from '../api';
import { iconFor } from '../segments';
import type { RouletteResult } from '../types';
import styles from './Roulette.module.css';

const ACTIVITY_LABEL: Record<string, string> = {
  'skill-quest': 'Start Skill Quest',
  'test-me': 'Start Test Me in 5',
  worksheet: 'Open the worksheet',
  flashcards: 'Open flashcards',
  video: 'Watch the video',
};

/**
 * "Your revision pick is…" — what the wheel landed on, what it involves, and one way in.
 *
 * "I did it" is what credits the time, because the task itself happens on another page and the
 * learner comes back here afterwards.
 */
export function ResultCard({
  result,
  spinning,
  onSpinAgain,
  onCompleted,
}: {
  result: RouletteResult;
  spinning?: boolean;
  onSpinAgain: () => void;
  /** So the page can refresh what today adds up to once the time has been credited. */
  onCompleted?: () => void;
}) {
  const [done, setDone] = useState(result.status === 'completed');
  const [xp, setXp] = useState(0);
  const [saving, setSaving] = useState(false);

  const complete = async () => {
    setSaving(true);
    try {
      const outcome = await completeSpin(result.id);
      setXp(outcome.xpEarned);
      setDone(true);
      onCompleted?.();
    } catch {
      // Nothing is lost: the pick stays open and the button can be pressed again.
    } finally {
      setSaving(false);
    }
  };

  const action = ACTIVITY_LABEL[result.task.activity.type] ?? 'Start';

  return (
    <section className={styles.result} aria-labelledby="roulette-result">
      <h2 className={styles.resultLead} id="roulette-result">
        <span className={styles.resultLeadText}>Your revision pick is…</span>
      </h2>

      <Card padding="lg" className={styles.resultCard}>
        <div className={styles.resultHead}>
          <span className={styles.resultBadge} aria-hidden>
            {iconFor(result.subjectName)}
          </span>
          <div className={styles.resultText}>
            <h3 className={styles.resultTopic}>{result.topic}</h3>
            <p className={styles.resultWhere}>
              {`${result.subjectName} · ${result.unitName}`}
              <Badge tone="success" className={styles.resultKind}>{result.task.kind}</Badge>
            </p>
            <p className={styles.resultBlurb}>{result.task.blurb}</p>
            {result.reason && <p className={styles.hint}>{result.reason}</p>}
          </div>
        </div>

        <div className={styles.resultActions}>
          <ButtonLink to={result.task.activity.url} block trailingIcon={<IoArrowForward />}>
            {action}
          </ButtonLink>
          {done ? (
            <Badge tone="success" icon={<IoCheckmarkCircle />}>
              {xp > 0 ? `Done · +${xp} XP` : 'Done'}
            </Badge>
          ) : (
            <Button variant="secondary" loading={saving} onClick={() => void complete()}>
              I did it
            </Button>
          )}
        </div>

        <ul className={styles.facts}>
          <li className={styles.fact}>
            <IoTimeOutline aria-hidden />
            <span>
              <strong>{`~${result.task.minutes} mins`}</strong>
              Recommended time
            </span>
          </li>
          <li className={styles.fact}>
            <IoBarChartOutline aria-hidden />
            <span>
              <strong>Mixed</strong>
              Difficulty
            </span>
          </li>
          <li className={styles.fact}>
            <IoDocumentTextOutline aria-hidden />
            <span>
              <strong>{result.task.kind}</strong>
              What is included
            </span>
          </li>
        </ul>
      </Card>

      <p className={styles.notWhat}>Not what you wanted?</p>
      <div className={styles.resultNav}>
        <Button
          variant="secondary"
          loading={spinning}
          leadingIcon={<IoRefreshOutline />}
          onClick={onSpinAgain}
        >
          Spin again
        </Button>
        <Link className={styles.editWheel} to="/roulette/build">
          <IoPencilOutline aria-hidden />
          Edit wheel
        </Link>
      </div>
    </section>
  );
}
