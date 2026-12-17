import { useEffect, useId, useMemo, useState } from 'react';
import { IoCheckmark, IoClose, IoColorPaletteOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { Button } from '../kit';
import s from '../styles/studio.module.css';
import { dayName } from '../timetableGrid';
import {
  HUES,
  HUE_LABELS,
  SHADES,
  SHADE_LABELS,
  defaultColour,
  ruleKey,
  type ColourChoice,
  type ColourRules,
  type ColourScope,
} from '../timetableColours';
import type { ClassView, SlotView } from '../types';
import c from './TimetableColours.module.css';

const SCOPES: Array<{ key: ColourScope; label: string }> = [
  { key: 'class', label: 'Class' },
  { key: 'subject', label: 'Subject' },
  { key: 'lesson', label: 'Single lesson' },
];

type Target = { id: string; label: string; subject: string };

function targetsFor(scope: ColourScope, classes: ClassView[], slots: SlotView[]): Target[] {
  const lessons = slots.filter((slot) => slot.kind === 'lesson');
  if (scope === 'class') return classes.map((cls) => ({ id: cls.id, label: [cls.subject, cls.name].filter(Boolean).join(' · ') || cls.name, subject: cls.subject }));
  if (scope === 'subject') {
    const names = new Map<string, string>();
    for (const subject of [...classes.map((cls) => cls.subject), ...lessons.map((slot) => slot.subject)]) {
      if (subject.trim()) names.set(subject.trim().toLowerCase(), subject.trim());
    }
    return [...names.values()].sort().map((name) => ({ id: name, label: name, subject: name }));
  }
  return lessons.map((slot) => ({
    id: slot.id,
    label: `${[slot.subject, slot.className || slot.title].filter(Boolean).join(' · ')} — ${dayName(slot.day)} ${slot.start}`,
    subject: slot.subject,
  }));
}

/**
 * "Timetable colours" (#1285): choose a colour and shade for a class, a subject or one lesson. The
 * timetable previews each change at once; Save keeps them, closing without saving puts them back.
 */
export function ColoursPanel({
  classes,
  slots,
  saved,
  onPreview,
  onSave,
  onClose,
}: {
  classes: ClassView[];
  slots: SlotView[];
  saved: ColourRules;
  onPreview: (rules: ColourRules) => void;
  onSave: (rules: ColourRules) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [scope, setScope] = useState<ColourScope>('class');
  const targets = useMemo(() => targetsFor(scope, classes, slots), [scope, classes, slots]);
  const [targetId, setTargetId] = useState('');
  const [draft, setDraft] = useState<ColourRules>(saved);
  const target = targets.find((item) => item.id === targetId) ?? targets[0];

  useEffect(() => {
    onPreview(draft);
    // Preview each change; the page owns what is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const current: ColourChoice | null = target ? (draft[ruleKey(scope, target.id)] ?? defaultColour(target.subject)) : null;
  const choose = (next: Partial<ColourChoice>) => {
    if (!target || !current) return;
    setDraft((rules) => ({ ...rules, [ruleKey(scope, target.id)]: { ...current, ...next } }));
  };

  return (
    <section className={c.panel} aria-labelledby={`${id}-title`}>
      <div className={c.head}>
        <h2 id={`${id}-title`} className={c.title}>
          <IoColorPaletteOutline aria-hidden="true" /> Timetable colours
        </h2>
        <span className={c.live}>Live preview</span>
        <button type="button" className={s.closeButton} onClick={onClose} aria-label="Close colours">
          <IoClose aria-hidden="true" />
        </button>
      </div>

      <div>
        <p className={c.groupLabel}>Colour by</p>
        <div className={c.scopes} role="group" aria-label="Colour by">
          {SCOPES.map((item) => (
            <button
              key={item.key}
              type="button"
              className={c.scope}
              aria-pressed={scope === item.key}
              onClick={() => {
                setScope(item.key);
                setTargetId('');
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {target && current ? (
        <>
          <div>
            <label className={c.groupLabel} htmlFor={`${id}-target`}>
              Apply to
            </label>
            <select id={`${id}-target`} className={s.select} value={target.id} onChange={(event) => setTargetId(event.target.value)}>
              {targets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className={c.groupLabel} id={`${id}-colour`}>
              Colour
            </p>
            <div className={c.swatches} role="radiogroup" aria-labelledby={`${id}-colour`}>
              {HUES.map((hue) => (
                <button
                  key={hue}
                  type="button"
                  role="radio"
                  aria-checked={current.hue === hue}
                  aria-label={HUE_LABELS[hue]}
                  className={cx(c.swatch, c[`hue_${hue}`])}
                  onClick={() => choose({ hue })}
                >
                  {current.hue === hue ? <IoCheckmark aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className={c.groupLabel} id={`${id}-shade`}>
              Shade
            </p>
            <div className={c.shades} role="radiogroup" aria-labelledby={`${id}-shade`}>
              {SHADES.map((shade) => (
                <button
                  key={shade}
                  type="button"
                  role="radio"
                  aria-checked={current.shade === shade}
                  className={cx(c.shade, c.tinted, c[`hue_${current.hue}`], c[`shade_${shade}`])}
                  onClick={() => choose({ shade })}
                >
                  {current.shade === shade ? <IoCheckmark aria-hidden="true" /> : null}
                  {SHADE_LABELS[shade]}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <p className={s.hint}>{scope === 'lesson' ? 'Add a lesson to your timetable first.' : 'Add a class first.'}</p>
      )}

      <div className={c.actions}>
        <Button block onClick={() => onSave(draft)}>
          Save colours
        </Button>
        <Button variant="ghost" small block onClick={() => setDraft({})}>
          Reset to default
        </Button>
      </div>
    </section>
  );
}
