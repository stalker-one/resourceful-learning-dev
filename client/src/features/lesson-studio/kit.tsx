/**
 * LessonStudio's own small primitives, so every page has the same buttons, cards, chips and
 * dialogs from the designs (purple primary actions, fine borders) without restyling the site kit.
 */

import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { IoAlertCircleOutline, IoCheckmarkCircle, IoClose, IoInformationCircleOutline, IoSparkles, IoTimeOutline } from 'react-icons/io5';
import { Link, type LinkProps } from 'react-router-dom';
import { cx } from '../../ui/cx';
import s from './styles/studio.module.css';
import type { LessonStatus } from './types';

type Variant = 'primary' | 'secondary' | 'outline' | 'soft' | 'ghost' | 'danger';

const variantClass: Record<Variant, string> = {
  primary: s.primary,
  secondary: s.secondary,
  outline: s.outline,
  soft: s.soft,
  ghost: s.ghost,
  danger: s.danger,
};

type Look = { variant?: Variant; small?: boolean; block?: boolean; icon?: ReactNode; trailing?: ReactNode };

function buttonClass({ variant = 'primary', small, block }: Look, extra?: string): string {
  return cx(s.button, variantClass[variant], small && s.small, block && s.block, extra);
}

export function Button({ variant, small, block, icon, trailing, className, children, type = 'button', ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={buttonClass({ variant, small, block }, className)} {...rest}>
      {icon}
      {children}
      {trailing}
    </button>
  );
}

export function LinkButton({ variant, small, block, icon, trailing, className, children, ...rest }: Look & LinkProps) {
  return (
    <Link className={buttonClass({ variant, small, block }, className)} {...rest}>
      {icon}
      {children}
      {trailing}
    </Link>
  );
}

export function PageHeader({ icon, eyebrow, title, subtitle, actions }: { icon?: ReactNode; eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className={s.pageHeader}>
      <div className={s.pageTitleRow}>
        {icon ? <span className={s.pageIcon} aria-hidden="true">{icon}</span> : null}
        <div>
          {eyebrow ? <p className={s.eyebrow}>{eyebrow}</p> : null}
          <h1 className={s.pageTitle}>{title}</h1>
          {subtitle ? <p className={s.pageSubtitle}>{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className={s.pageActions}>{actions}</div> : null}
    </header>
  );
}

export function Card({ title, icon, action, className, children, labelledBy, as: Tag = 'section' }: { title?: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string; children: ReactNode; labelledBy?: string; as?: 'section' | 'div' | 'article' }) {
  const id = useId();
  const headingId = labelledBy ?? (title ? id : undefined);
  return (
    <Tag className={cx(s.card, className)} aria-labelledby={headingId}>
      {title ? (
        <div className={s.cardHeader}>
          <h2 className={s.cardTitle} id={headingId}>
            {icon}
            {title}
          </h2>
          {action}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}

const STATUS: Record<LessonStatus, { label: string; className: string; icon: ReactNode }> = {
  ready: { label: 'Ready to teach', className: s.chipReady, icon: <IoCheckmarkCircle aria-hidden="true" /> },
  draft: { label: 'Draft', className: s.chipDraft, icon: <IoSparkles aria-hidden="true" /> },
  taught: { label: 'Taught', className: s.chipTaught, icon: <IoCheckmarkCircle aria-hidden="true" /> },
  'needs-planning': { label: 'Needs planning', className: s.chipNeeds, icon: <IoTimeOutline aria-hidden="true" /> },
};

export function StatusChip({ status, short = false }: { status: LessonStatus; short?: boolean }) {
  const look = STATUS[status];
  const label = short && status === 'ready' ? 'Ready' : look.label;
  return (
    <span className={cx(s.chip, look.className)}>
      {look.icon}
      {label}
    </span>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      {icon}
      <strong>{title}</strong>
      {children ? <span>{children}</span> : null}
      {action}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  return (
    <div className={cx(s.notice, tone === 'error' && s.noticeError)} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'error' ? <IoAlertCircleOutline aria-hidden="true" /> : <IoInformationCircleOutline aria-hidden="true" />}
      <div>{children}</div>
    </div>
  );
}

export function Loading({ label = 'Loading', lines = 3 }: { label?: string; lines?: number }) {
  return (
    <div className={s.loading} aria-busy="true" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className={s.skeleton} />
      ))}
    </div>
  );
}

export function Field({ label, hint, error, required, children, className, htmlFor }: { label: string; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string; htmlFor: string }) {
  return (
    <div className={cx(s.field, className)}>
      <label className={s.label} htmlFor={htmlFor}>
        {label}
        {required ? <span className={s.required} aria-hidden="true"> *</span> : null}
      </label>
      {children}
      {error ? <span className={s.error} role="alert">{error}</span> : hint ? <span className={s.hint}>{hint}</span> : null}
    </div>
  );
}

/** Multi-select chips (learning needs, resources, "next time"): each one is a toggle button. */
export function ToggleChips({ label, options, value, onChange }: { label: string; options: readonly string[]; value: string[]; onChange: (next: string[]) => void }) {
  return (
    <div className={s.chipGroup} role="group" aria-label={label}>
      {options.map((option) => {
        const on = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            className={s.toggleChip}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((item) => item !== option) : [...value, option])}
          >
            {on ? <IoCheckmarkCircle aria-hidden="true" /> : null}
            {option}
          </button>
        );
      })}
    </div>
  );
}

export type TabDef<K extends string> = { key: K; label: string; count?: number; icon?: ReactNode };

export function Tabs<K extends string>({ label, tabs, value, onChange }: { label: string; tabs: TabDef<K>[]; value: K; onChange: (key: K) => void }) {
  return (
    <div className={s.tabs} role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === value}
          className={s.tab}
          onClick={() => onChange(tab.key)}
        >
          {tab.icon}
          {tab.label}
          {tab.count !== undefined ? <span className={s.count}>({tab.count})</span> : null}
        </button>
      ))}
    </div>
  );
}

/** A dialog: labelled, Escape closes it, focus moves in on open and back out on close. */
export function Dialog({ title, open, onClose, children, footer, wide = false, icon }: { title: string; open: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; icon?: ReactNode }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement as HTMLElement | null;
    const focusable = panel.current?.querySelector<HTMLElement>('input, select, textarea, button:not([data-close])');
    (focusable ?? panel.current)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className={s.modalBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} className={cx(s.modal, wide && s.modalWide)} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className={s.modalHead}>
          <div className={s.pageTitleRow}>
            {icon ? <span className={s.pageIcon} aria-hidden="true">{icon}</span> : null}
            <h2 className={s.modalTitle} id={titleId}>{title}</h2>
          </div>
          <button type="button" className={s.closeButton} onClick={onClose} aria-label="Close" data-close>
            <IoClose aria-hidden="true" />
          </button>
        </div>
        <div className={s.modalBody}>{children}</div>
        {footer ? <div className={s.modalFoot}>{footer}</div> : null}
      </div>
    </div>
  );
}

/** The marker on anything the AI suggested that the teacher should check before relying on it. */
export function AiSuggested({ children = 'AI-suggested — check against your framework' }: { children?: ReactNode }) {
  return (
    <span className={s.aiBadge}>
      <IoSparkles aria-hidden="true" />
      {children}
    </span>
  );
}

