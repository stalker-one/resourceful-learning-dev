import { useEffect, useState, type ReactNode } from 'react';
import { IoEyeOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { Dialog, Loading, Notice } from '../kit';
import { errorText } from '../lib';
import type { OutlineBlock, TemplateOutline } from '../types';
import p from './TemplatePreview.module.css';

type Group = { kind: 'bullets'; items: OutlineBlock[] } | { kind: 'block'; block: OutlineBlock };

/** Consecutive bullets become one list. */
function grouped(blocks: OutlineBlock[]): Group[] {
  const groups: Group[] = [];
  for (const block of blocks) {
    const last = groups[groups.length - 1];
    if (block.kind === 'bullet' && last?.kind === 'bullets') last.items.push(block);
    else if (block.kind === 'bullet') groups.push({ kind: 'bullets', items: [block] });
    else groups.push({ kind: 'block', block });
  }
  return groups;
}

function Block({ block }: { block: OutlineBlock }) {
  if (block.kind === 'slide') {
    return (
      <h3 className={p.slide}>
        <span className={p.slideNumber}>Slide {block.level}</span>
        {block.text}
      </h3>
    );
  }
  if (block.kind === 'heading') {
    return block.level <= 1 ? <h3 className={cx(p.heading, block.level === 0 && p.title)}>{block.text}</h3> : <h4 className={p.subheading}>{block.text}</h4>;
  }
  if (block.kind === 'note') return <p className={p.note}>Notes: {block.text}</p>;
  if (block.kind === 'table') {
    return (
      <div className={p.tableWrap}>
        <table className={p.table}>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className={cx(!cell && p.empty)}>
                    {cell || 'Empty box'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return <p className={p.paragraph}>{block.text}</p>;
}

/** An outline drawn as a page: headings, paragraphs, bullet lists and tables, in order. */
export function OutlinePage({ outline }: { outline: TemplateOutline }) {
  return (
    <section className={p.page} aria-label="Template preview">
      {outline.blocks.length ? null : <p className={p.paragraph}>This file has no text to show.</p>}
      {grouped(outline.blocks).map((group, index) =>
        group.kind === 'bullets' ? (
          <ul key={index} className={p.bullets}>
            {group.items.map((item, itemIndex) => (
              <li key={itemIndex}>{item.text}</li>
            ))}
          </ul>
        ) : (
          <Block key={index} block={group.block} />
        ),
      )}
      {outline.truncated ? <p className={p.note}>The preview shows the first part of the file.</p> : null}
    </section>
  );
}

/**
 * What a template holds, read in order (#1262): a built-in layout filled with the sample lesson,
 * or an uploaded file as it is. Text only: fonts, colours and pictures stay in the file.
 */
export function TemplatePreview({
  title,
  open,
  onClose,
  load,
  intro,
  footer,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  load: () => Promise<TemplateOutline>;
  intro?: ReactNode;
  footer?: ReactNode;
}) {
  const [outline, setOutline] = useState<TemplateOutline | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setOutline(null);
    setError('');
    load()
      .then((found) => live && setOutline(found))
      .catch((err: unknown) => live && setError(errorText(err, 'We could not open the preview.')));
    return () => {
      live = false;
    };
    // `load` is a new function each render; the dialog loads once each time it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog title={title} open={open} onClose={onClose} wide icon={<IoEyeOutline aria-hidden="true" />} footer={footer}>
      {intro ? <p className={p.intro}>{intro}</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!outline && !error ? <Loading label="Loading the preview" /> : null}
      {outline ? (
        <OutlinePage outline={outline} />
      ) : null}
    </Dialog>
  );
}
