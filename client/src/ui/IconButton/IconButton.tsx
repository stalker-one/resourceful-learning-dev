import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from '../cx';
import { buttonClassName, type ButtonSize, type ButtonVariant } from '../Button/Button';
import buttonStyles from '../Button/Button.module.css';
import styles from './IconButton.module.css';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & {
  /** Accessible name — icon-only buttons must always have one. */
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
};

/** Square button that shows only an icon; `label` becomes the accessible name and tooltip. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'ghost', size = 'md', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cx(buttonClassName({ variant, size }), buttonStyles.iconOnly, styles[size], className)}
      {...rest}
    >
      <span className={styles.icon} aria-hidden>{icon}</span>
    </button>
  );
});
