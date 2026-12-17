import type { FormEvent } from 'react';
import { resolveAssetUrl } from '../../../../utils/api';
import { MAX_TOP_QUOTES, emptyTopQuote, type OverviewTopQuoteData } from '../../types';
import styles from './TopQuotesEditor.module.css';
import { usePicturePreviews } from './usePicturePreviews';

type TextKey = Exclude<keyof OverviewTopQuoteData, 'imageUrl' | 'imagePath'>;

const SHORT_FIELDS: { key: TextKey; label: string; max: number; placeholder: string }[] = [
  { key: 'theme', label: 'Theme', max: 80, placeholder: 'e.g. Ambition and downfall' },
  { key: 'who', label: 'Speaker', max: 80, placeholder: 'e.g. Macbeth' },
  { key: 'act', label: 'Act', max: 30, placeholder: 'e.g. Act 1' },
  { key: 'scene', label: 'Scene', max: 30, placeholder: 'e.g. Scene 7' },
];

const LONG_FIELDS: { key: TextKey; label: string; max: number }[] = [
  { key: 'meaning', label: 'Quick meaning', max: 800 },
  { key: 'analysis', label: 'AO2 analysis', max: 1200 },
  { key: 'why', label: 'Why it matters', max: 800 },
];

/**
 * "Top 5 quotes you must know for AO2" (#1132): each quote's words, notes and picture. The
 * pictures used to be fixed in the code, so nobody could find where to change them.
 */
export function TopQuotesEditor({
  quotes,
  files,
  saving,
  onChange,
  onFile,
  onSubmit,
}: {
  quotes: OverviewTopQuoteData[];
  /** A new picture chosen for each quote, uploaded on save. */
  files: (File | null)[];
  saving: boolean;
  onChange: (quotes: OverviewTopQuoteData[], files: (File | null)[]) => void;
  onFile: (index: number, file: File | null) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const previews = usePicturePreviews(files);
  const rows = quotes.length ? quotes : [emptyTopQuote()];

  const set = (index: number, key: keyof OverviewTopQuoteData, value: string) => {
    const next = rows.map((quote, i) => (i === index ? { ...quote, [key]: value } : quote));
    onChange(next, files);
  };

  const move = (index: number, by: -1 | 1) => {
    const to = index + by;
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    const nextFiles = [...files];
    [next[index], next[to]] = [next[to]!, next[index]!];
    [nextFiles[index], nextFiles[to]] = [nextFiles[to] ?? null, nextFiles[index] ?? null];
    onChange(next, nextFiles);
  };

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <h2 className={styles.title}>Top quotes</h2>
      <p className={styles.lead}>
        The “Top {rows.length} quotes you must know for AO2” section on the Overview. Change a picture with
        <strong> Choose picture</strong>, then <strong>Save top quotes</strong>. Learners see these in this order.
      </p>

      <ol className={styles.list}>
        {rows.map((quote, index) => {
          const picture = previews[index] || (quote.imageUrl ? resolveAssetUrl(quote.imageUrl) : '');
          const n = String(index + 1).padStart(2, '0');
          return (
            <li key={index} className={styles.card}>
              <div className={styles.cardHead}>
                <span className={styles.num}>{n}</span>
                <strong className={styles.cardTitle}>{quote.theme || quote.text || 'New quote'}</strong>
                <div className={styles.cardActions}>
                  <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move quote ${n} up`}>
                    ↑
                  </button>
                  <button type="button" onClick={() => move(index, 1)} disabled={index === rows.length - 1} aria-label={`Move quote ${n} down`}>
                    ↓
                  </button>
                  <button
                    type="button"
                    className={styles.remove}
                    onClick={() => onChange(rows.filter((_, i) => i !== index), files.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className={styles.body}>
                <label className={styles.picture}>
                  <span className={styles.label}>Picture</span>
                  {picture ? (
                    <img src={picture} alt="" className={styles.pictureImg} />
                  ) : (
                    <span className={styles.pictureEmpty}>No picture</span>
                  )}
                  <span className={styles.pictureBtn}>{files[index] ? 'Picture chosen — save to keep it' : 'Choose picture'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={`Picture for quote ${n}`}
                    onChange={(event) => onFile(index, event.target.files?.[0] ?? null)}
                  />
                </label>
                {quote.imageUrl || files[index] ? (
                  <button
                    type="button"
                    className={styles.clearPicture}
                    onClick={() => {
                      onFile(index, null);
                      const next = rows.map((q, i) => (i === index ? { ...q, imageUrl: '', imagePath: '' } : q));
                      onChange(next, files.map((f, i) => (i === index ? null : f)));
                    }}
                  >
                    Remove picture
                  </button>
                ) : null}

                <label className={styles.wide}>
                  <span className={styles.label}>Quote</span>
                  <textarea
                    value={quote.text}
                    rows={2}
                    maxLength={400}
                    aria-label={`Quote ${n}`}
                    onChange={(event) => set(index, 'text', event.target.value)}
                  />
                </label>
                <div className={styles.shortGrid}>
                  {SHORT_FIELDS.map((field) => (
                    <label key={field.key}>
                      <span className={styles.label}>{field.label}</span>
                      <input
                        value={quote[field.key]}
                        maxLength={field.max}
                        placeholder={field.placeholder}
                        aria-label={`${field.label} for quote ${n}`}
                        onChange={(event) => set(index, field.key, event.target.value)}
                      />
                    </label>
                  ))}
                </div>
                {LONG_FIELDS.map((field) => (
                  <label key={field.key} className={styles.wide}>
                    <span className={styles.label}>{field.label}</span>
                    <textarea
                      value={quote[field.key]}
                      rows={2}
                      maxLength={field.max}
                      aria-label={`${field.label} for quote ${n}`}
                      onChange={(event) => set(index, field.key, event.target.value)}
                    />
                  </label>
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      <div className={styles.footer}>
        <button
          type="button"
          className={styles.add}
          disabled={rows.length >= MAX_TOP_QUOTES}
          onClick={() => onChange([...rows, emptyTopQuote()], [...rows.map((_, i) => files[i] ?? null), null])}
        >
          Add quote
        </button>
        <button type="submit" className={styles.save} disabled={saving}>
          {saving ? 'Saving…' : 'Save top quotes'}
        </button>
      </div>
    </form>
  );
}
