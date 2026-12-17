import { Button, Input } from '../../../ui';
import styles from '../pages/TemplateBuilder.module.css';

/**
 * The two field shapes the builder's steps share.
 *
 * Both exist for the same reason: a template is a patch, so "not set" has to survive a round trip
 * and be distinguishable from zero or from black. An empty number field sends `undefined`, and a
 * colour can always be cleared back to the key stage's own.
 */

export function NumberField({
  label,
  value,
  placeholder,
  step = 0.5,
  onChange,
}: {
  label: string;
  value: number | undefined;
  placeholder: string;
  step?: number;
  onChange: (next: number | undefined) => void;
}) {
  return (
    <Input
      type="number"
      label={label}
      step={step}
      value={value ?? ''}
      placeholder={placeholder}
      hint={`Default ${placeholder}`}
      onChange={(event) => {
        const raw = event.target.value;
        onChange(raw === '' ? undefined : Number(raw));
      }}
    />
  );
}

export function ColourField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | undefined;
  onChange: (next: string | undefined) => void;
}) {
  return (
    <label className={styles.colour}>
      <span>{label}</span>
      <span className={styles.colourRow}>
        <input
          type="color"
          aria-label={label}
          value={value ?? '#2f6bb3'}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button variant="ghost" size="sm" onClick={() => onChange(undefined)} disabled={!value}>
          Clear
        </Button>
      </span>
    </label>
  );
}
