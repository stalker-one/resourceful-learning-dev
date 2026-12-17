import type { ReactNode } from 'react';
import { useId } from 'react';
import { IoDocumentTextOutline, IoEaselOutline, IoPrintOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { LESSON_FORMATS } from '../formats';
import type { LessonFormat } from '../types';
import f from './FormatPicker.module.css';

const ICONS: Record<LessonFormat, ReactNode> = {
  docx: <IoDocumentTextOutline aria-hidden="true" />,
  pptx: <IoEaselOutline aria-hidden="true" />,
  pdf: <IoPrintOutline aria-hidden="true" />,
};

/**
 * Word, PowerPoint or PDF (#1304): three cards with a picture and a line each, so a teacher sees
 * at a glance what they will get. The planner saves the choice on the lesson; Download opens on it.
 */
export function FormatPicker({
  legend,
  value,
  onChange,
  disabled = false,
}: {
  legend: ReactNode;
  value: LessonFormat;
  onChange: (format: LessonFormat) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={f.picker}>
      <legend className={f.legend}>{legend}</legend>
      <div className={f.cards}>
        {LESSON_FORMATS.map((item) => (
          <label key={item.value} className={cx(f.card, value === item.value && f.chosen)}>
            <input type="radio" name={name} value={item.value} checked={value === item.value} onChange={() => onChange(item.value)} disabled={disabled} className={f.radio} />
            <span className={f.icon}>{ICONS[item.value]}</span>
            <span className={f.text}>
              <strong>{item.label}</strong>
              <small>{item.description}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
