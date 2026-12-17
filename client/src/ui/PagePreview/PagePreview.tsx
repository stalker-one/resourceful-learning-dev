import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IoExpand } from 'react-icons/io5';
import { Button } from '../Button/Button';
import { Modal } from '../Modal/Modal';
import { cx } from '../cx';
import styles from './PagePreview.module.css';

/** A4 at 96dpi — the size the print pipeline lays a page out at. */
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;

export type PagePreviewProps = {
  /** A whole HTML document: what the print pipeline produces, not a fragment. */
  html: string;
  /**
   * How many pages this document prints as, from the renderer that paginated it.
   *
   * It cannot be worked out here. A browser applies `@page` and the break rules only when it
   * prints, so this HTML is one continuous strip on screen however many sheets it comes to —
   * which is how a worksheet that previewed as one page downloaded as two (#298). Pass `null`
   * where nothing has said, and the count is left off rather than guessed at.
   */
  pages?: number | null;
  /** Accessible name for the frame, e.g. "Adding Within 20 preview". */
  title: string;
  /** Shown in place of the page until the html arrives. */
  loading?: boolean;
  /** Put above the page: a page picker, a key stage selector, whatever the screen needs. */
  toolbar?: ReactNode;
  /** Hide the expand control where the page is already as big as it will get. */
  expandable?: boolean;
  className?: string;
};

/**
 * A printed page, shown whole.
 *
 * The page has a fixed size in millimetres, and the panel it sits in does not, so the frame is
 * rendered at the real page width and scaled down to whatever room there is — measured, never
 * guessed, because a guess is what left the preview showing a squeezed column. The frame grows
 * to its document's own height, so a worksheet that runs to three pages scrolls rather than
 * being cut off at the first, and the expand control opens it at reading size.
 */
export function PagePreview({
  html,
  pages = null,
  title,
  loading = false,
  toolbar,
  expandable = true,
  className,
}: PagePreviewProps) {
  const [expanded, setExpanded] = useState(false);
  const counted = !loading && html && pages && pages > 0 ? pages : null;

  return (
    <div className={cx(styles.root, className)}>
      {(toolbar || expandable || counted) && (
        <div className={styles.bar}>
          <div className={styles.toolbar}>{toolbar}</div>
          {counted && (
            // Said once, and said by the only thing that knows: the sheet carries its own
            // "Page 1 of 2" in its footer, and this is the same number from the same renderer.
            <p className={styles.pages}>
              Prints as {counted} {counted === 1 ? 'page' : 'pages'}
            </p>
          )}
          {expandable && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setExpanded(true)}
              disabled={loading || !html}
            >
              <IoExpand aria-hidden="true" /> Full screen
            </Button>
          )}
        </div>
      )}

      <Page html={html} title={title} loading={loading} />

      {expandable && (
        <Modal open={expanded} onClose={() => setExpanded(false)} title={title} size="lg">
          <Page html={html} title={`${title}, full screen`} loading={loading} />
        </Modal>
      )}
    </div>
  );
}

function Page({ html, title, loading }: { html: string; title: string; loading: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const [pageHeight, setPageHeight] = useState(PAGE_HEIGHT);

  // The panel is narrower than a page on most screens, so measure it and shrink the sheet to fit.
  useLayoutEffect(() => {
    const element = holder.current;
    if (!element) return undefined;
    const fit = (width: number) => {
      if (width > 0) setScale(Math.min(1, width / PAGE_WIDTH));
    };
    fit(element.clientWidth);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => fit(entries[0]?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // A worksheet may run to more than one page; let the frame grow to its document so the whole
  // thing is reachable by scrolling instead of being clipped at the first page.
  const measure = useCallback(() => {
    const document = frame.current?.contentDocument;
    const height = document?.body?.scrollHeight ?? 0;
    setPageHeight(height > 0 ? Math.max(height, PAGE_HEIGHT) : PAGE_HEIGHT);
  }, []);

  useEffect(() => {
    if (!html) setPageHeight(PAGE_HEIGHT);
  }, [html]);

  if (loading || !html) {
    return (
      <div ref={holder} className={styles.page}>
        <p className={styles.hint}>{loading ? 'Preview loading…' : 'Nothing to preview yet.'}</p>
      </div>
    );
  }

  return (
    <div
      ref={holder}
      className={styles.page}
      style={{ height: `${Math.round(pageHeight * scale)}px` }}
    >
      <iframe
        ref={frame}
        className={styles.frame}
        title={title}
        srcDoc={html}
        width={PAGE_WIDTH}
        height={pageHeight}
        onLoad={measure}
        style={{ transform: `scale(${scale})` }}
      />
    </div>
  );
}
