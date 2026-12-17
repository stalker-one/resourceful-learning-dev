import {
  IoBookOutline,
  IoCheckmark,
  IoCheckmarkDoneOutline,
  IoDocumentTextOutline,
  IoListOutline,
  IoSparklesOutline,
} from 'react-icons/io5';
import type { ReactNode } from 'react';
import { Button } from '../../../ui/Button/Button';
import { Card } from '../../../ui/Card/Card';
import { cx } from '../../../ui/cx';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import { GENERATION_STEPS, stageView } from '../stages';
import type { WorksheetDraft } from '../types';
import styles from './Wizard.module.css';

const STEP_ICONS: Record<string, ReactNode> = {
  curriculum: <IoBookOutline />,
  questions: <IoListOutline />,
  answers: <IoCheckmarkDoneOutline />,
  layout: <IoDocumentTextOutline />,
  final: <IoSparklesOutline />,
};

/** What the sheet is, so the teacher can see they asked for the right thing while it is made. */
function Subject({ draft }: { draft: WorksheetDraft }) {
  const parts = [draft.labels?.yearGroup, draft.labels?.subject, draft.labels?.topic].filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <p className={styles.buildingWhat}>
      {parts.map((part, index) => (
        <span key={part as string}>
          {index > 0 && <span aria-hidden> · </span>}
          {part}
        </span>
      ))}
      {draft.difficulty && <span className={styles.buildingBand}>{draft.difficulty}</span>}
    </p>
  );
}

/**
 * The generation screen: the five named steps from the design, lit by the engine's own progress
 * events, with the percentage it reports. The teacher can always back out.
 */
export function GenerationProgress({
  stage,
  percent,
  draft,
  onCancel,
}: {
  stage: string;
  percent: number;
  draft: WorksheetDraft;
  onCancel: () => void;
}) {
  const view = stageView(stage, percent);

  return (
    <Card padding="lg" className={styles.progressCard}>
      <div className={styles.buildingHead}>
        <span className={styles.buildingIcon} aria-hidden><IoDocumentTextOutline /></span>
        <div>
          <h2 className={styles.buildingTitle}>Building your worksheet…</h2>
          <Subject draft={draft} />
        </div>
      </div>

      <ol className={styles.steps}>
        {GENERATION_STEPS.map((step, index) => {
          const done = index < view.current;
          const now = index === view.current;
          return (
            <li
              key={step.key}
              className={cx(styles.step, done && styles.stepDone, now && styles.stepNow)}
              aria-current={now ? 'step' : undefined}
            >
              <span className={styles.stepMark} aria-hidden>
                {done ? <IoCheckmark /> : STEP_ICONS[step.key]}
              </span>
              <span className={styles.stepLabel}>{step.label}</span>
            </li>
          );
        })}
      </ol>

      {/* One live region for the whole screen: a screen reader hears the step and the percentage
          together rather than two separate announcements fighting each other. */}
      <div role="status" aria-live="polite" className={styles.stack}>
        <ProgressBar value={percent} label="Generating your worksheet" showValue />
        <p className={styles.progressStage}>
          <strong>{view.step.label}</strong>
          <span className={styles.progressDetail}>{view.step.detail}</span>
        </p>
      </div>

      <div className={styles.nav}>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}
