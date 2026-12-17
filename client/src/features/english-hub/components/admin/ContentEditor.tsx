import { useState, type ReactNode } from 'react';
import { IoAdd, IoArrowDown, IoArrowUp, IoChevronDown, IoChevronForward, IoImageOutline, IoTrashOutline } from 'react-icons/io5';
import { putInUploads, sanitizeImageFile } from '../../api';
import { resolveAssetUrl } from '../../../../utils/api';
import { cx } from '../../../../ui/cx';
import styles from './ContentEditor.module.css';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };

/** Fields that are the page's plumbing, not its words: shown as a label, never edited. */
const READ_ONLY = new Set(['key', 'id', 'sceneKey', 'actKey', 'themeKey', 'characterKey', 'quizKey', 'extractSceneKey']);
/** Picture descriptions from the document: shown under the picture as a hint. */
const HINTS = new Set(['imageBrief']);
/** Text fields that are always a paragraph, however short they start. */
const LONG = /(summary|description|text|body|overview|analysis|meaning|why|paragraph|answer|intro|about|context|note|explanation|feedback|tip|whatHappened|whyItMatters)$/i;

/** `whyItMatters` → "Why it matters". */
function humanise(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The words a list item is known by, for its collapsed header. */
function itemTitle(item: Json, index: number): string {
  if (item && typeof item === 'object' && !Array.isArray(item)) {
    for (const field of ['title', 'name', 'label', 'prompt', 'question', 'q', 'text', 'heading', 'key']) {
      const value = (item as Obj)[field];
      if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 90);
    }
  }
  if (typeof item === 'string' && item.trim()) return item.slice(0, 90);
  return `Item ${index + 1}`;
}

/** An empty copy of `value`'s shape: what "Add" puts in a list. */
function blank(value: Json): Json {
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, blank(v)]));
  }
  if (typeof value === 'number') return 0;
  if (typeof value === 'boolean') return false;
  if (typeof value === 'string') return '';
  return null;
}

type FieldProps = {
  name: string;
  value: Json;
  onChange: (next: Json) => void;
  /** Sibling fields, for an image's `imageBrief`. */
  siblings?: Obj;
  path: string;
};

function ImageField({ name, value, onChange, siblings, path }: FieldProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = typeof value === 'string' ? value : '';
  const brief = typeof siblings?.imageBrief === 'string' ? siblings.imageBrief : '';
  return (
    <div className={styles.image}>
      {url ? (
        <img className={styles.thumb} src={resolveAssetUrl(url)} alt="" />
      ) : (
        <span className={styles.thumbEmpty} aria-hidden>
          <IoImageOutline />
        </span>
      )}
      <div className={styles.imageBody}>
        <span className={styles.label}>{humanise(name)}</span>
        {brief ? <span className={styles.hint}>Suggested picture: {brief}</span> : null}
        {error ? <span className={styles.error}>{error}</span> : null}
        <div className={styles.row}>
          <label className={styles.button}>
            {busy ? 'Uploading…' : url ? 'Change picture' : 'Add picture'}
            <input
              type="file"
              accept="image/*"
              className={styles.hidden}
              aria-label={`${url ? 'Change' : 'Add'} picture: ${path}`}
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setBusy(true);
                setError('');
                putInUploads(sanitizeImageFile(file))
                  .then((uploaded) => onChange(uploaded.url))
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Upload failed'))
                  .finally(() => setBusy(false));
              }}
            />
          </label>
          {url ? (
            <button type="button" className={styles.linkButton} onClick={() => onChange('')}>
              Remove
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Field({ name, value, onChange, siblings, path }: FieldProps) {
  if (name === 'imageUrl' || name.endsWith('ImageUrl')) {
    return <ImageField name={name === 'imageUrl' ? 'Picture' : name} value={value} onChange={onChange} siblings={siblings} path={path} />;
  }
  if (Array.isArray(value)) return <ListField name={name} value={value} onChange={onChange} path={path} />;
  if (value && typeof value === 'object') {
    return (
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{humanise(name)}</legend>
        <ObjectFields value={value} onChange={onChange} path={path} />
      </fieldset>
    );
  }
  if (typeof value === 'boolean') {
    return (
      <label className={styles.check}>
        <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
        {humanise(name)}
      </label>
    );
  }
  if (typeof value === 'number') {
    return (
      <label className={styles.field}>
        <span className={styles.label}>{humanise(name)}</span>
        <input type="number" value={value} onChange={(e) => onChange(Number(e.target.value) || 0)} />
      </label>
    );
  }
  const text = value == null ? '' : String(value);
  const long = LONG.test(name) || text.length > 70 || text.includes('\n');
  return (
    <label className={styles.field}>
      <span className={styles.label}>{humanise(name)}</span>
      {long ? (
        <textarea value={text} rows={Math.min(8, Math.max(2, Math.ceil(text.length / 90)))} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={text} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function ObjectFields({ value, onChange, path }: { value: Obj; onChange: (next: Obj) => void; path: string }) {
  const entries = Object.entries(value);
  const plumbing = entries.filter(([k, v]) => READ_ONLY.has(k) && (typeof v === 'string' || typeof v === 'number'));
  return (
    <div className={styles.fields}>
      {plumbing.length ? (
        <p className={styles.plumbing}>
          {plumbing.map(([k, v]) => (
            <span key={k}>
              {humanise(k)}: <code>{String(v)}</code>
            </span>
          ))}
        </p>
      ) : null}
      {entries
        .filter(([k]) => !HINTS.has(k) && !plumbing.some(([p]) => p === k))
        .map(([k, v]) => (
          <Field
            key={k}
            name={k}
            value={v}
            siblings={value}
            path={`${path} › ${humanise(k)}`}
            onChange={(next) => onChange({ ...value, [k]: next })}
          />
        ))}
    </div>
  );
}

function ListField({ name, value, onChange, path }: { name: string; value: Json[]; onChange: (next: Json[]) => void; path: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const shape = value[0];
  const primitive = shape === undefined || typeof shape !== 'object' || shape === null;

  const move = (from: number, to: number) => {
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item as Json);
    onChange(next);
    setOpen(to);
  };

  let body: ReactNode;
  if (primitive) {
    body = (
      <ul className={styles.chips}>
        {value.map((item, i) => (
          <li key={i} className={styles.chipRow}>
            <input
              aria-label={`${humanise(name)} ${i + 1}`}
              value={item == null ? '' : String(item)}
              onChange={(e) => onChange(value.map((v, j) => (j === i ? e.target.value : v)))}
            />
            <button type="button" className={styles.iconButton} aria-label={`Remove ${humanise(name)} ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <IoTrashOutline aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    );
  } else {
    body = (
      <ol className={styles.items}>
        {value.map((item, i) => {
          const expanded = open === i;
          return (
            <li key={i} className={cx(styles.item, expanded && styles.itemOpen)}>
              <div className={styles.itemHead}>
                <button type="button" className={styles.itemToggle} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : i)}>
                  {expanded ? <IoChevronDown aria-hidden /> : <IoChevronForward aria-hidden />}
                  <span className={styles.itemIndex}>{i + 1}</span>
                  <span className={styles.itemTitle}>{itemTitle(item, i)}</span>
                </button>
                <span className={styles.itemTools}>
                  <button type="button" className={styles.iconButton} aria-label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <IoArrowUp aria-hidden />
                  </button>
                  <button type="button" className={styles.iconButton} aria-label="Move down" disabled={i === value.length - 1} onClick={() => move(i, i + 1)}>
                    <IoArrowDown aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`Remove ${itemTitle(item, i)}`}
                    onClick={() => {
                      if (!window.confirm(`Remove “${itemTitle(item, i)}”?`)) return;
                      onChange(value.filter((_, j) => j !== i));
                      setOpen(null);
                    }}
                  >
                    <IoTrashOutline aria-hidden />
                  </button>
                </span>
              </div>
              {expanded && item && typeof item === 'object' && !Array.isArray(item) ? (
                <div className={styles.itemBody}>
                  <ObjectFields
                    value={item as Obj}
                    path={`${path} › ${itemTitle(item, i)}`}
                    onChange={(next) => onChange(value.map((v, j) => (j === i ? next : v)))}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className={styles.list}>
      <div className={styles.listHead}>
        <span className={styles.legend}>
          {humanise(name)} <span className={styles.count}>({value.length})</span>
        </span>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            onChange([...value, shape === undefined ? '' : blank(shape)]);
            if (!primitive) setOpen(value.length);
          }}
        >
          <IoAdd aria-hidden /> Add
        </button>
      </div>
      {body}
    </div>
  );
}

type Props = {
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
};

/**
 * Every field of a page's content as a form (#989): text as inputs, lists as collapsible items that
 * can be added, removed and reordered, and every `imageUrl` as a picture slot with the document's
 * picture brief beside it. Works for any page's shape, so no page needs its own admin form.
 */
export function ContentEditor({ value, onChange }: Props) {
  return (
    <div className={styles.root}>
      <ObjectFields value={value as Obj} onChange={(next) => onChange(next)} path="Page" />
    </div>
  );
}
