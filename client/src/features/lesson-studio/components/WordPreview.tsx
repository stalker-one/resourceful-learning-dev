import { useEffect, useRef, useState } from 'react';
import { Loading, Notice } from '../kit';
import w from './WordPreview.module.css';

/**
 * A Word file drawn on the page as Word lays it out: its fonts, colours, tables, headers and
 * pictures (#1303). It is the very file the Download button saves, so what the teacher checks
 * here is what opens in Word. `docx-preview` is loaded only when a file is shown.
 */
export function WordPreview({ file, label }: { file: Blob; label: string }) {
  const body = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'drawing' | 'ready' | 'failed'>('drawing');

  useEffect(() => {
    const target = body.current;
    if (!target) return undefined;
    let live = true;
    setState('drawing');
    target.replaceChildren();
    import('docx-preview')
      .then(({ renderAsync }) =>
        renderAsync(file, target, undefined, {
          className: 'docx',
          inWrapper: true,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
        }),
      )
      .then(() => {
        if (live) setState('ready');
      })
      .catch(() => {
        if (!live) return;
        target.replaceChildren();
        setState('failed');
      });
    return () => {
      live = false;
    };
  }, [file]);

  return (
    <div className={w.frame}>
      {state === 'drawing' ? <Loading label="Opening the Word file" lines={3} /> : null}
      {state === 'failed' ? <Notice tone="error">We could not show this file here. Download it to open it in Word.</Notice> : null}
      <div ref={body} className={w.pages} role="document" aria-label={label} aria-busy={state === 'drawing'} hidden={state === 'failed'} />
    </div>
  );
}
