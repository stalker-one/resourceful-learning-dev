import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IoClose } from 'react-icons/io5';
import { cx } from '../cx';
import { IconButton } from '../IconButton/IconButton';
import styles from './Modal.module.css';

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';
/** Prefer a field over the header Close button so typing does not land on X (#465). */
const PREFERRED_FOCUS = 'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])';

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Slide in from the right edge instead of centring. */
  variant?: 'dialog' | 'drawer';
  /** Set false for destructive confirmations that must be answered. */
  closeOnBackdrop?: boolean;
  className?: string;
};

/** Accessible dialog/drawer: portal, focus trap, Escape + backdrop close, body scroll lock, focus restore. */
export function Modal({ open, onClose, title, description, children, footer, size = 'md', variant = 'dialog', closeOnBackdrop = true, className }: ModalProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const panel = panelRef.current;
    const preferred = panel?.querySelector<HTMLElement>(PREFERRED_FOCUS);
    const first = preferred ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key === 'Tab' && panel) {
        const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('aria-hidden'));
        if (items.length === 0) return;
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        if (event.shiftKey && document.activeElement === firstItem) { event.preventDefault(); lastItem.focus(); }
        else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); firstItem.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      restoreRef.current?.focus?.();
    };
    // Only when `open` flips — a new `onClose` identity must not re-focus the Close button (#465).
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const onBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdrop && event.target === event.currentTarget) onClose();
  };

  return createPortal(
    <div className={cx(styles.backdrop, variant === 'drawer' && styles.drawerBackdrop)} onMouseDown={onBackdrop}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-desc` : undefined}
        tabIndex={-1}
        className={cx(styles.panel, styles[size], variant === 'drawer' && styles.drawer, className)}
      >
        <div className={styles.header}>
          <div>
            <h2 className={styles.title} id={`${id}-title`}>{title}</h2>
            {description && <p className={styles.description} id={`${id}-desc`}>{description}</p>}
          </div>
          <IconButton label="Close" icon={<IoClose />} size="sm" onClick={onClose} className={styles.close} />
        </div>
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export type DrawerProps = Omit<ModalProps, "variant">;

/** Right-edge panel with the same focus/keyboard behaviour as Modal. */
export function Drawer(props: DrawerProps) {
  return <Modal {...props} variant="drawer" />;
}
