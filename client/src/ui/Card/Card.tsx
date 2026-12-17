import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Card.module.css';

export type CardVariant = 'default' | 'glass' | 'elevated' | 'flat';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export type CardProps = HTMLAttributes<HTMLElement> & {
  variant?: CardVariant;
  padding?: CardPadding;
  /** Hover lift + focus ring for clickable cards. */
  interactive?: boolean;
  /** Render as another element, e.g. `article`, `section`, `li`. */
  as?: ElementType;
  children?: ReactNode;
};

/** Surface container. Compose with `CardHeader` / `CardFooter` for common layouts. */
export function Card({ variant = 'default', padding = 'md', interactive = false, as: Tag = 'div', className, children, ...rest }: CardProps) {
  return (
    <Tag className={cx(styles.card, styles[variant], styles[padding], interactive && styles.interactive, className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, action, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx(styles.header, className)}>
      <div>
        <h3 className={styles.title}>{title}</h3>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(styles.footer, className)}>{children}</div>;
}
