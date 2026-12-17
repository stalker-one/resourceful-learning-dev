import type { CSSProperties, ElementType, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx';
import styles from './layout.module.css';

export type ContainerProps = HTMLAttributes<HTMLElement> & { size?: 'narrow' | 'default' | 'wide'; as?: ElementType };

/** Horizontal page gutter + max width. */
export function Container({ size = 'default', as: Tag = 'div', className, children, ...rest }: ContainerProps) {
  return <Tag className={cx(styles.container, styles[size], className)} {...rest}>{children}</Tag>;
}

export type PageHeaderProps = {
  /** Small uppercase label above the title — "WORKSHEET BUILDER". */
  eyebrow?: ReactNode;
  /** Plain part of the title — "Create a". */
  title: ReactNode;
  /** Gradient-highlighted part — "Worksheet". */
  accent?: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned actions or decoration. */
  actions?: ReactNode;
  className?: string;
};

/** Eyebrow + gradient headline + subtitle, with an actions slot. */
export function PageHeader({ eyebrow, title, accent, subtitle, actions, className }: PageHeaderProps) {
  return (
    <header className={cx(styles.header, className)}>
      <div className={styles.headerText}>
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 className={styles.title}>
          {title}
          {accent && <> <span className={styles.accent}>{accent}</span></>}
        </h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}

export type SplitLayoutProps = {
  children: ReactNode;
  rail: ReactNode;
  railPosition?: 'right' | 'left';
  /** CSS width of the rail column, e.g. "20rem". */
  railWidth?: string;
  /** Keep the rail visible while the main column scrolls. */
  stickyRail?: boolean;
  className?: string;
};

/** Main column + side rail (wizard + reassurance card, dashboard + countdowns). Stacks on narrow screens. */
export function SplitLayout({ children, rail, railPosition = 'right', railWidth, stickyRail = false, className }: SplitLayoutProps) {
  const style = railWidth ? ({ '--rail': railWidth } as CSSProperties) : undefined;
  return (
    <div className={cx(styles.split, railPosition === 'left' && styles.railLeft, className)} style={style}>
      <div>{children}</div>
      <div className={cx(styles.rail, stickyRail && styles.sticky)}>{rail}</div>
    </div>
  );
}

export type GridProps = HTMLAttributes<HTMLDivElement> & {
  /** Minimum column width; columns auto-fill. */
  min?: string;
};

/** Responsive auto-fill grid for cards and tiles. */
export function Grid({ min = '16rem', className, children, ...rest }: GridProps) {
  const style = { '--min': min } as CSSProperties;
  return <div className={cx(styles.grid, className)} style={style} {...rest}>{children}</div>;
}
