import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Fragment } from 'react';
import styles from './MathText.module.css';

/** `$…$` and `\( … \)` — everything outside them is ordinary prose. */
const SEGMENT = /\$([^$]+)\$|\\\(([\s\S]+?)\\\)/g;
/** A stem flagged `latex` is usually a sentence with maths in it, not one big formula. */
const LOOKS_LIKE_MATHS = /^[\s\d+\-*/^=()<>.,x-z{}\\|[\]]+$/i;

function render(value: string, display: boolean): string {
  return katex.renderToString(value, { throwOnError: false, displayMode: display });
}

/**
 * Typesets the maths inside a string and leaves the words alone.
 *
 * Handing a whole sentence to KaTeX strips its spaces ("Statethewordequation…"), so only the
 * delimited segments — or a string that is nothing but maths — go through the typesetter.
 */
export function MathText({ value, display = false }: { value: string; display?: boolean }) {
  if (!value) return null;

  if (!value.includes('$') && !value.includes('\\(')) {
    if (!LOOKS_LIKE_MATHS.test(value)) return <>{value}</>;
    return <span className={styles.math} dangerouslySetInnerHTML={{ __html: render(value, display) }} />;
  }

  const parts: Array<{ text: string; maths: boolean }> = [];
  let last = 0;
  for (const match of value.matchAll(SEGMENT)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: value.slice(last, start), maths: false });
    parts.push({ text: match[1] ?? match[2] ?? '', maths: true });
    last = start + match[0].length;
  }
  if (last < value.length) parts.push({ text: value.slice(last), maths: false });

  return (
    <>
      {parts.map((part, index) => (part.maths ? (
        <span
          key={index}
          className={styles.math}
          dangerouslySetInnerHTML={{ __html: render(part.text, display) }}
        />
      ) : (
        <Fragment key={index}>{part.text}</Fragment>
      )))}
    </>
  );
}
