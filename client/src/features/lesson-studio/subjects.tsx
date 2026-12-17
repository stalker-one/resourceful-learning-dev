import { cx } from '../../ui/cx';
import s from './styles/studio.module.css';
import { subjectLook } from './subjectLook';

/** The coloured subject square used on the timetable, lesson rows and class cards. */
export function SubjectTile({ subject, className }: { subject?: string; className?: string }) {
  const { tone, Icon } = subjectLook(subject);
  return (
    <span className={cx(s.subjectTile, tone, className)} aria-hidden="true">
      <Icon />
    </span>
  );
}
