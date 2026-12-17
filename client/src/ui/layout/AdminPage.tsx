import type { ReactNode } from 'react';
import { cx } from '../cx';
import styles from './AdminPage.module.css';

export type AdminPageProps = {
  title: string;
  description?: string;
  /** Right-hand controls in the header band (primary action, filters). */
  actions?: ReactNode;
  /** Something small between the title and the band — a breadcrumb, a step rail. */
  eyebrow?: ReactNode;
  /** Below the band, full width: a step rail the content is read against. */
  rail?: ReactNode;
  /**
   * How much room the content gets. `read` (the default) keeps the 72rem column that long
   * text and forms want; `wide` lets a table or a list use the shell; `fill` also makes the
   * content exactly as tall as what is left of the window, so a workbench scrolls its own
   * panes instead of the page.
   */
  width?: 'read' | 'wide' | 'fill';
  className?: string;
  children: ReactNode;
};

/**
 * Body of an admin console page: a brand-gradient header band with the page title, then a
 * padded content column. The rail, top bar and admin gate come from the sidebar `AppShell`
 * (`core/shell/AdminShell`), so this never renders a second navigation or `<main>`.
 */
export function AdminPage({
  title,
  description,
  actions,
  eyebrow,
  rail,
  width = 'read',
  className,
  children,
}: AdminPageProps) {
  return (
    <div className={cx(styles.page, width === 'fill' && styles.pageFill, className)}>
      <header className={styles.band}>
        <div className={cx(styles.bandInner, width !== 'read' && styles.bandWide)}>
          <div className={styles.heading}>
            {eyebrow && <div className={styles.eyebrow}>{eyebrow}</div>}
            <h1 className={styles.title}>{title}</h1>
            {description && <p className={styles.description}>{description}</p>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      </header>
      {rail}
      <div
        className={cx(
          styles.content,
          width !== 'read' && styles.contentWide,
          width === 'fill' && styles.contentFill,
        )}
      >
        {children}
      </div>
    </div>
  );
}
