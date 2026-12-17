import type { CurriculumLabels, CurriculumValue } from '../../core/curriculum';
import styles from './CurriculumPicker.module.css';

type Chip = { key: string; text: string };

function chipsFor(value: CurriculumValue, labels: CurriculumLabels = {}): Chip[] {
  const chips: Chip[] = [];
  if (value.keyStage) chips.push({ key: 'keyStage', text: labels.keyStage || value.keyStage });
  if (value.yearGroup) chips.push({ key: 'yearGroup', text: labels.yearGroup || value.yearGroup });
  if (value.subjectId != null) chips.push({ key: 'subject', text: labels.subject || `Subject ${value.subjectId}` });
  if (value.unitId != null) chips.push({ key: 'unit', text: labels.unit || `Unit ${value.unitId}` });
  if (value.topicId != null) chips.push({ key: 'topic', text: labels.topic || `Topic ${value.topicId}` });
  if (value.skill) chips.push({ key: 'skill', text: labels.skill || value.skill });
  if (value.examBoard) chips.push({ key: 'examBoard', text: labels.examBoard || value.examBoard });
  if (value.weakAreas) chips.push({ key: 'weakAreas', text: 'Weak areas' });
  return chips;
}

type CurriculumSummaryProps = {
  value: CurriculumValue;
  labels?: CurriculumLabels;
};

export function CurriculumSummary({ value, labels }: CurriculumSummaryProps) {
  const chips = chipsFor(value, labels);
  if (chips.length === 0) {
    return <p className={styles.hint}>No curriculum selected yet.</p>;
  }
  return (
    <ul className={styles.chips} aria-label="Selected curriculum">
      {chips.map((chip) => (
        <li key={chip.key} className={styles.chip}>{chip.text}</li>
      ))}
    </ul>
  );
}
