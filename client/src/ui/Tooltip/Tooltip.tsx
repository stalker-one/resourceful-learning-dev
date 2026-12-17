import { cloneElement, useId, useState, type ReactElement, type ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Tooltip.module.css';

export type TooltipProps = {
  /** Tooltip text. Keep it short; it is also exposed via `aria-describedby`. */
  content: ReactNode;
  /** A single focusable element (button, link, icon button). */
  children: ReactElement<Record<string, unknown>>;
  placement?: 'top' | 'bottom';
  className?: string;
};

/** Hover/focus tooltip. Shows on mouse enter and keyboard focus, hides on Escape. */
export function Tooltip({ content, children, placement = 'top', className }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = cloneElement(children, {
    'aria-describedby': open ? id : undefined,
    onMouseEnter: (event: unknown) => { setOpen(true); (children.props.onMouseEnter as ((e: unknown) => void) | undefined)?.(event); },
    onMouseLeave: (event: unknown) => { setOpen(false); (children.props.onMouseLeave as ((e: unknown) => void) | undefined)?.(event); },
    onFocus: (event: unknown) => { setOpen(true); (children.props.onFocus as ((e: unknown) => void) | undefined)?.(event); },
    onBlur: (event: unknown) => { setOpen(false); (children.props.onBlur as ((e: unknown) => void) | undefined)?.(event); },
    onKeyDown: (event: { key: string }) => { if (event.key === 'Escape') setOpen(false); (children.props.onKeyDown as ((e: unknown) => void) | undefined)?.(event); },
  });
  return (
    <span className={cx(styles.wrap, className)}>
      {trigger}
      {open && (
        <span role="tooltip" id={id} className={cx(styles.bubble, styles[placement])}>
          {content}
        </span>
      )}
    </span>
  );
}
