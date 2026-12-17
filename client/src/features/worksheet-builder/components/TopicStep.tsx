import { type ReactNode } from 'react';
import { useSubjectLock } from '../../../core/features';
import { Card } from '../../../ui/Card/Card';
import { TopicPicker } from '../../../ui/TopicPicker';
import type { WorksheetDraft } from '../types';
import styles from './Wizard.module.css';

/**
 * What the worksheet is about (#1106).
 *
 * This was 387 lines: a row of year pills, a grid of subject cards, a grid of unit cards, a grid
 * of topic cards, a search box over the lot, and the loading and empty states each of those
 * needed. It asked the same question Flashcards and Test Me in 5 ask, in a fourth different
 * shape, and a teacher moving between the three tools had to learn it again each time.
 *
 * It is the shared `TopicPicker` now — key stage and year, subject, then unit and topic, in three
 * columns. Everything this file used to do about loading the curriculum, cascading a change down
 * the levels and searching it lives there, once.
 */
export function TopicStep({
  draft,
  onChange,
  error,
}: {
  draft: WorksheetDraft;
  onChange: (draft: WorksheetDraft) => void;
  /** Why the step was refused. Shown against the block that is actually unanswered (#981). */
  error?: ReactNode;
}) {
  // One Subject is bought for a subject, so the others are not choices here (#562).
  const subjectLock = useSubjectLock();

  return (
    <TopicPicker
      value={draft.curriculum}
      labels={draft.labels}
      locked={subjectLock.locked}
      lockedHint={subjectLock.lockedHint}
      /*
       * The picker renders its own error line. Anything richer than a string belongs to the step
       * that raised it, so only a plain message is handed down.
       */
      error={typeof error === 'string' ? error : undefined}
      onChange={(curriculum, labels) => onChange({ ...draft, curriculum, labels })}
    />
  );
}

/**
 * What the rail says has been chosen so far.
 *
 * Reworded for the optional topic (#1106): the unit is a complete answer, so a draft that has one
 * no longer asks for a topic it does not need. With a topic it names the topic; with only a unit
 * it names the unit and says the worksheet covers all of it.
 */
export function SelectionCard({ draft }: { draft: WorksheetDraft }) {
  const { labels, curriculum } = draft;
  // KS3 has no year until its unit is chosen (#1196), so the key stage stands in for it.
  const headline = [labels.yearGroup || labels.keyStage, labels.subject].filter(Boolean).join(' · ');
  return (
    <Card padding="md" className={styles.selectionCard}>
      <h2 className={styles.railTitle}>Your selection</h2>
      {headline ? (
        <>
          <p className={styles.selectionHeadline}>{headline}</p>
          <p className={styles.selectionDetail}>
            {curriculum.topicId
              ? labels.topic
              : curriculum.unitId
                ? `${labels.unit} — the whole unit`
                : 'Choose a unit to continue'}
          </p>
        </>
      ) : (
        <p className={styles.selectionDetail}>Choose a key stage to begin.</p>
      )}
    </Card>
  );
}
