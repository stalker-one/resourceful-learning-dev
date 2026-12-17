import { useEffect, useMemo, useRef } from 'react';
import { Badge } from '../../../ui/Badge/Badge';
import { Card } from '../../../ui/Card/Card';
import { Input } from '../../../ui/Input/Input';
import { MathKeypad } from '../../../ui/MathKeypad/MathKeypad';
import { MathText } from '../../../ui/MathText/MathText';
import { cx } from '../../../ui/cx';
import type { TestQuestion } from '../types';
import styles from './TestMe.module.css';

const DIFFICULTY_TONE = { foundation: 'success', mixed: 'info', higher: 'violet' } as const;

/** Symbol strip only when the answer is likely to need maths/science notation (#477). */
export function needsSymbolKeypad(question: TestQuestion, subject?: string): boolean {
  if (question.type === 'numeric') return true;
  if (question.type !== 'short') return false;
  if (question.latex) return true;
  const name = (subject || '').toLowerCase();
  if (name.includes('math')) return true;
  if (name.includes('chem') || name.includes('physic')) return true;
  return false;
}

/**
 * One question. Choices are buttons the whole width of the card — the same target on a phone as
 * on a laptop — and 1…4 picks them from the keyboard; Enter submits. Typed answers get the symbol
 * strip only when the subject needs √, ², ⇌ and friends — not for plain word answers (#477).
 */
export function QuestionCard({
  question,
  index,
  value,
  subject,
  keyStage,
  disabled,
  onChange,
  onSubmit,
}: {
  question: TestQuestion;
  index: number;
  value: string;
  subject?: string;
  keyStage?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const options = useMemo(() => question.options ?? [], [question.options]);
  const choice = options.length > 0;
  const tone = DIFFICULTY_TONE[question.difficulty as keyof typeof DIFFICULTY_TONE] ?? 'neutral';
  const field = useRef<HTMLInputElement>(null);
  const keypad = needsSymbolKeypad(question, subject);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (disabled) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        onSubmit();
        return;
      }
      if (!choice) return;
      const position = Number(event.key) - 1;
      if (position >= 0 && position < options.length) onChange(options[position].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choice, disabled, onChange, onSubmit, options]);

  /** Symbols land where the caret is, not at the end of whatever has been typed. */
  const insert = (text: string) => {
    const input = field.current;
    if (!input) {
      onChange(value + text);
      return;
    }
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    onChange(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => {
      input.focus();
      const caret = start + text.length;
      input.setSelectionRange(caret, caret);
    });
  };

  return (
    <Card className={cx(styles.card, styles.cardInStage)} variant="flat" padding="lg">
      <div className={styles.questionHead}>
        {/* Progress bar already says "Question n of m" — keep difficulty only (#477). */}
        <span className={styles.counter} aria-hidden="true">
          {`Q${index + 1}`}
        </span>
        <div className={styles.tags}>
          {question.marks > 1 && (
            <Badge tone="neutral" outline>{`${question.marks} marks`}</Badge>
          )}
          <Badge tone={tone}>{question.difficulty}</Badge>
        </div>
      </div>

      <h2 className={styles.stem}>
        {question.latex ? <MathText value={question.stem} /> : question.stem}
      </h2>

      {choice ? (
        <div className={styles.options} role="group" aria-label="Answers">
          {options.map((option, position) => (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              aria-pressed={value === option.id}
              className={cx(styles.option, value === option.id && styles.optionSelected)}
              onClick={() => onChange(option.id)}
            >
              <span className={styles.optionKey} aria-hidden>{position + 1}</span>
              <span className={styles.optionLabel}>
                {question.latex ? <MathText value={option.label} /> : option.label}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className={styles.answer}>
          <Input
            ref={field}
            label={question.type === 'numeric' ? 'Your answer (a number)' : 'Your answer'}
            inputMode={question.type === 'numeric' ? 'decimal' : 'text'}
            autoComplete="off"
            autoFocus
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
          />
          {keypad && (
            <MathKeypad subject={subject} keyStage={keyStage} disabled={disabled} onInsert={insert} />
          )}
        </div>
      )}
    </Card>
  );
}
